use super::*;
use std::io::{Seek, SeekFrom};
use std::os::windows::fs::OpenOptionsExt;
type ResultV = Result<Value, String>;
pub fn stage(app: &AppHandle, msg: &str) {
    let _ = app.emit("forge-log", msg);
}
pub fn hash(app: &AppHandle, file: &mut fs::File, bytes: u64) -> R {
    file.seek(SeekFrom::Start(0)).map_err(err)?;
    let mut sha = Sha256::new();
    let mut data = vec![0; 1024 * 1024];
    let mut done = 0u64;
    let start = Instant::now();
    let mut last = start;
    loop {
        let n = file.read(&mut data).map_err(err)?;
        if n == 0 {
            break;
        }
        sha.update(&data[..n]);
        done += n as u64;
        if last.elapsed().as_millis() > 125 || done == bytes {
            let _ = app.emit(
                "image-progress",
                json!([
                    done,
                    bytes,
                    done as f64 / start.elapsed().as_secs_f64().max(0.001)
                ]),
            );
            last = Instant::now()
        }
    }
    if done != bytes {
        return Err("File changed".into());
    }
    Ok(format!("{:x}", sha.finalize()))
}
fn catalog(
    app: AppHandle,
    path: String,
    action: String,
    serial: String,
    device: String,
    digest: String,
    expected: Option<Value>,
    phrase: String,
) -> ResultV {
    let _guard = port()?;
    let p = Path::new(&path);
    if !p.is_absolute() {
        return Err("Select an absolute path".into());
    }
    if p.is_dir() && action == "inspect" {
        let mut entries = vec![];
        for entry in fs::read_dir(p).map_err(err)?.flatten().take(4000) {
            let f = entry.path();
            if !entry.file_type().is_ok_and(|t| t.is_file()) {
                continue;
            }
            if matches!(
                f.extension()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_ascii_lowercase()
                    .as_str(),
                "img" | "bin" | "txt" | "zip" | "tgz" | "xml" | "gz"
            ) {
                entries.push(f)
            }
        }
        entries.sort();
        return Ok(json!({"kind":"Folder","entries":entries}));
    }
    let ext = p
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase();
    if !p.is_file()
        || !matches!(
            ext.as_str(),
            "img" | "zip" | "tgz" | "gz" | "bin" | "xml" | "txt"
        )
    {
        return Err("Unsupported format".into());
    }
    let mut f = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(p)
        .map_err(err)?;
    let size = f.metadata().map_err(err)?.len();
    if size == 0 {
        return Err("Empty file".into());
    }
    let mut entries = vec![];
    let mut meta = String::new();
    let mut kind = ext.to_uppercase();
    let mut payload = false;
    let mut targets = Vec::new();
    match ext.as_str() {
        "zip" => {
            let mut z = zip::ZipArchive::new(&mut f).map_err(err)?;
            for name in z.file_names().take(80) {
                entries.push(name.chars().take(200).collect::<String>())
            }
            if let Ok(entry) = z.by_name("META-INF/com/android/metadata") {
                entry.take(65536).read_to_string(&mut meta).map_err(err)?;
            }
            if !meta.is_empty() {
                kind = "Android OTA".into()
            }
            payload = z
                .file_names()
                .any(|n| n == "payload.bin" || n == "META-INF/com/google/android/update-binary");
            if action == "ota" && !payload {
                return Err("Missing OTA payload".into());
            }
        }
        "tgz" | "gz" => {
            let mut child = Command::new(
                Path::new(&std::env::var("SystemRoot").map_err(err)?).join("System32/tar.exe"),
            )
            .args(["-tzf", &path])
            .creation_flags(0x08000000)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(err)?;
            let mut raw = Vec::new();
            let res = child
                .stdout
                .take()
                .unwrap()
                .take(65536)
                .read_to_end(&mut raw);
            let _ = child.kill();
            let _ = child.wait();
            res.map_err(err)?;
            entries = String::from_utf8_lossy(&raw)
                .lines()
                .take(80)
                .map(|s| s.chars().take(200).collect())
                .collect();
            if entries.is_empty() {
                return Err("Unreadable TGZ".into());
            }
        }
        "txt" | "xml" => {
            let mut data = vec![];
            (&mut f)
                .take(1024 * 1024)
                .read_to_end(&mut data)
                .map_err(err)?;
            entries = String::from_utf8_lossy(&data)
                .lines()
                .filter(|l| {
                    ["partition", "file_name", "filename", "platform", "label="]
                        .iter()
                        .any(|k| l.to_lowercase().contains(k))
                })
                .take(100)
                .map(|s| s.trim().chars().take(200).collect())
                .collect();
        }
        _ => {
            let mut magic = [0; 8];
            f.read_exact(&mut magic).map_err(err)?;
            kind = match &magic {
                b"ANDROID!" => "Android boot",
                b"VNDRBOOT" => "Vendor boot",
                _ if &magic[..4] == b"CrAU" => "OTA payload",
                _ if magic[..4] == [0x3a, 0xff, 0x26, 0xed] => "Android sparse",
                _ => "Raw / unknown",
            }
            .into();
            entries.push(format!("Header · {magic:02X?}"));
            if ext == "img" && size >= 64 {
                let mut header = [0; 64];
                f.rewind().map_err(err)?;
                f.read_exact(&mut header).map_err(err)?;
                for part in ["boot", "init_boot", "vendor_boot", "recovery"] {
                    if checks::header(part, &header, size, size).is_ok() {
                        targets.push(part);
                    }
                }
            }
        }
    }
    stage(&app, "SHA-256");
    let sha = hash(&app, &mut f, size)?;
    if action == "inspect" {
        // Only a preliminary format check. A device-specific preflight is still required.
        let ota_devices: Vec<_> = meta
            .lines()
            .filter_map(|line| line.strip_prefix("pre-device="))
            .flat_map(|s| s.split('|'))
            .filter(|d| !d.is_empty())
            .take(32)
            .collect();
        let full_ota = payload
            && ota_devices
                .first()
                .is_some_and(|d| checks::ota(&meta, d).is_ok());
        return Ok(
            json!({"path":path,"kind":kind,"size":size,"sha":sha,"entries":entries,
            "meta":meta,"fullOta":full_ota,"devices":ota_devices,"targets":targets}),
        );
    }
    if action != "ota"
        || ext != "zip"
        || serial.is_empty()
        || serial.starts_with('-')
        || serial.chars().any(char::is_whitespace)
    {
        return Err("Select a sideload device and full OTA ZIP".into());
    }
    let build = checks::ota(&meta, &device)?;
    if !sha.eq_ignore_ascii_case(digest.trim()) {
        return Err("Vendor SHA-256 mismatch".into());
    }
    let list = run(
        app.clone(),
        "adb".into(),
        String::new(),
        vec!["devices".into()],
        None,
    )?;
    if list
        .lines()
        .filter(|l| {
            l.split_whitespace()
                .take(2)
                .eq([serial.as_str(), "sideload"])
        })
        .count()
        != 1
    {
        return Err("Recovery: Apply update from ADB".into());
    }
    let plan = json!({"path":path,"serial":serial,"product":device,"target":"OTA","build":build,"sha":sha,"length":size,"tool":tool(&app,"adb")?});
    if let Some(original) = expected {
        if original != plan || phrase != format!("OTA {device}") {
            return Err("Plan changed".into());
        }
        stage(&app, "ADB sideload");
        let result = run(
            app,
            "adb".into(),
            serial,
            vec!["sideload".into(), path.clone()],
            None,
        )?;
        return Ok(json!({"log":result}));
    }
    Ok(plan)
}
#[tauri::command]
pub async fn firmware(
    app: AppHandle,
    path: String,
    action: String,
    serial: String,
    device: String,
    digest: String,
    expected: Option<Value>,
    phrase: String,
) -> ResultV {
    tauri::async_runtime::spawn_blocking(move || {
        catalog(app, path, action, serial, device, digest, expected, phrase)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub async fn partitions(app: AppHandle, serial: String) -> ResultV {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = port()?;
        let raw = run(
            app,
            "fastboot".into(),
            serial,
            vec!["getvar".into(), "all".into()],
            None,
        )?;
        let mut map = serde_json::Map::new();
        for line in raw.lines() {
            let clean = line.trim().trim_start_matches("(bootloader)").trim();
            if let Some((k, v)) = clean.rsplit_once(':') {
                let key = k.trim();
                if [
                    "product",
                    "current-slot",
                    "slot-count",
                    "slot-successful:a",
                    "slot-successful:b",
                    "slot-unbootable:a",
                    "slot-unbootable:b",
                    "slot-retry-count:a",
                    "slot-retry-count:b",
                    "unlocked",
                    "is-userspace",
                    "variant",
                    "hw-revision",
                ]
                .contains(&key)
                    || key.starts_with("partition-size:")
                    || key.starts_with("has-slot:")
                {
                    map.insert(key.into(), json!(v.trim()));
                }
            }
        }
        Ok(Value::Object(map))
    })
    .await
    .map_err(err)?
}
