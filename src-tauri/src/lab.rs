use super::*;
use tauri_plugin_notification::NotificationExt;

#[tauri::command]
pub fn notify_done(app: AppHandle, ok: bool, english: bool) -> Result<(), String> {
    let body = match (ok, english) {
        (true, true) => "Task finished",
        (false, true) => "Review task details",
        (true, false) => "Tugas selesai",
        _ => "Periksa detail tugas",
    };
    app.notification()
        .builder()
        .title("Nusantara Forge")
        .body(body)
        .show()
        .map_err(err)
}

// Never run tools from the archive, working directory or a path found in a file.
fn sdk() -> Option<PathBuf> {
    let mut roots: Vec<PathBuf> = ["ANDROID_HOME", "ANDROID_SDK_ROOT"]
        .iter()
        .filter_map(std::env::var_os)
        .map(PathBuf::from)
        .collect();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        roots.push(PathBuf::from(local).join("Android/Sdk"));
    }
    roots
        .into_iter()
        .filter(|p| p.is_absolute())
        .filter_map(|p| fs::read_dir(p.join("build-tools")).ok())
        .flatten()
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.join("aapt.exe").is_file())
        .max()
}
fn capture(cmd: &mut Command) -> R {
    let mut proc = cmd
        .creation_flags(0x08000000)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(err)?;
    let a = read(proc.stdout.take().unwrap());
    let b = read(proc.stderr.take().unwrap());
    let start = Instant::now();
    loop {
        if let Some(status) = proc.try_wait().map_err(err)? {
            let mut output = a.join().map_err(|_| "stdout")?;
            output.extend(b.join().map_err(|_| "stderr")?);
            let text = String::from_utf8_lossy(&output)
                .chars()
                .take(6000)
                .collect::<String>();
            return Ok(format!("{status}\n{text}"));
        }
        if start.elapsed().as_secs() > 40 {
            let _ = proc.kill();
            let _ = proc.wait();
            return Err("Timeout".into());
        }
        thread::sleep(Duration::from_millis(90));
    }
}
fn apk(p: &Path) -> R {
    let dir = sdk().ok_or("Android SDK Build Tools · aapt.exe")?;
    let info = capture(
        Command::new(dir.join("aapt.exe"))
            .args(["dump", "badging"])
            .arg(p),
    )?;
    let java = std::env::var_os("JAVA_HOME")
        .map(PathBuf::from)
        .filter(|j| j.is_absolute())
        .map(|j| j.join("bin/java.exe"));
    let jar = dir.join("lib/apksigner.jar");
    let cert = if let Some(exe) = java.filter(|f| f.is_file() && jar.is_file()) {
        capture(
            Command::new(exe)
                .arg("-jar")
                .arg(jar)
                .args(["verify", "--verbose", "--print-certs"])
                .arg(p),
        )?
    } else {
        "Unavailable · JAVA_HOME / apksigner.jar".into()
    };
    Ok(format!("apksigner\n{cert}\naapt\n{info}"))
}
fn inspect(path: String, action: String) -> Result<Value, String> {
    let p = Path::new(&path);
    if !p.is_absolute() || !p.is_file() {
        return Err("Select a local file".into());
    }
    let ext = p
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    match action.as_str() {
        "archive"
            if matches!(
                ext.as_str(),
                "zip" | "gz" | "tgz" | "7z" | "tar" | "xz" | "apk"
            ) =>
        {
            let exe = PathBuf::from(std::env::var_os("ProgramFiles").ok_or("ProgramFiles")?)
                .join("7-Zip/7zFM.exe");
            if !exe.is_file() {
                return Err("7-Zip x64 · Program Files".into());
            }
            Command::new(exe).arg(p).spawn().map_err(err)?;
            Ok(json!("7-Zip"))
        }
        "apk" if ext == "apk" => Ok(json!(apk(p)?)),
        "inspect" => {
            let mut f = fs::File::open(p).map_err(err)?;
            let size = f.metadata().map_err(err)?.len();
            let mut data = vec![0u8; size.min(32768) as usize];
            f.read_exact(&mut data).map_err(err)?;
            let hex = data
                .chunks(16)
                .take(32)
                .enumerate()
                .map(|(i, row)| format!("{:04X}   {:02X?}", i * 16, row))
                .collect::<Vec<_>>()
                .join("\n");
            let text = if matches!(ext.as_str(), "xml" | "log" | "txt" | "json" | "prop" | "md") {
                String::from_utf8_lossy(&data).into_owned()
            } else {
                String::new()
            };
            let kind = if data.starts_with(b"ANDROID!") {
                "Android boot"
            } else if data.starts_with(b"VNDRBOOT") {
                "Vendor boot"
            } else if data.starts_with(b"CrAU") {
                "OTA payload"
            } else if data.starts_with(b"AVB0") {
                "AVB"
            } else if data.starts_with(&[0x3a, 0xff, 0x26, 0xed]) {
                "Android sparse"
            } else if data.get(4096..4100) == Some(b"gDla") {
                "Dynamic partitions (super)"
            } else if data.get(1080..1082) == Some(&[0x53, 0xef]) {
                "ext4"
            } else if data.get(1024..1028) == Some(&[0xe2, 0xe1, 0xf5, 0xe0]) {
                "EROFS"
            } else {
                ext.as_str()
            };
            let mut hash = Sha256::new();
            hash.update(&data);
            let mut buf = [0; 65536];
            loop {
                let n = f.read(&mut buf).map_err(err)?;
                if n == 0 {
                    break;
                }
                hash.update(&buf[..n]);
            }
            let mut entries = Vec::new();
            if matches!(ext.as_str(), "zip" | "apk") {
                let z = zip::ZipArchive::new(f).map_err(err)?;
                entries = z
                    .file_names()
                    .take(200)
                    .map(|s| s.chars().take(200).collect::<String>())
                    .collect()
            }
            Ok(
                json!({"path":path,"size":size,"kind":kind,"sha":format!("{:x}",hash.finalize()),"hex":hex,"text":text,"entries":entries}),
            )
        }
        _ => Err("Unsupported file or action".into()),
    }
}
#[tauri::command]
pub async fn inspect_local(path: String, action: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || inspect(path, action))
        .await
        .map_err(err)?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn limited_file_actions() {
        assert!(inspect("relative.zip".into(), "archive".into()).is_err());
        let p = std::env::current_exe()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        assert!(inspect(p.clone(), "apk".into()).is_err());
        assert!(inspect(p, "archive".into()).is_err())
    }
    #[test]
    fn file_hash() {
        let p = std::env::temp_dir().join(format!("forge-test-{}.prop", std::process::id()));
        fs::write(&p, "abc").unwrap();
        let v = inspect(p.to_string_lossy().into_owned(), "inspect".into()).unwrap();
        let _ = fs::remove_file(p);
        assert_eq!(v["text"], "abc");
        assert_eq!(
            v["sha"],
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
