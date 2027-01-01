#![windows_subsystem = "windows"]
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager};
type R = Result<String, String>;
fn err(e: impl ToString) -> String {
    e.to_string()
}
fn base(app: &AppHandle) -> PathBuf {
    let dir = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_owned();
    if dir.join("portable.flag").exists() {
        dir.join("ForgeData")
    } else {
        app.path().app_local_data_dir().unwrap()
    }
}
fn tool(app: &AppHandle, name: &str) -> Result<PathBuf, String> {
    let root = base(app);
    let exe = format!("{name}.exe");
    let mut dirs = vec![];
    if let Ok(p) = fs::read_to_string(root.join(format!("{name}.path"))) {
        dirs.push(PathBuf::from(p))
    }
    dirs.push(root.join(if name == "scrcpy" {
        "scrcpy"
    } else {
        "platform-tools"
    }));
    dirs.push(
        std::env::current_exe()
            .unwrap()
            .parent()
            .unwrap()
            .to_owned(),
    );
    let here = std::env::current_exe()
        .unwrap()
        .parent()
        .unwrap()
        .to_path_buf();
    let sub = if name == "scrcpy" {
        "scrcpy"
    } else {
        "platform-tools"
    };
    dirs.extend([
        here.join(sub),
        here.join("tools").join(sub),
        app.path().app_local_data_dir().unwrap().join(sub),
    ]);
    for key in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Some(sdk) = std::env::var_os(key) {
            dirs.push(PathBuf::from(sdk).join("platform-tools"))
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        let folder = PathBuf::from(local);
        dirs.push(folder.join("Android/Sdk/platform-tools"));
        dirs.push(folder.join("Microsoft/WinGet/Links"));
    }
    if let Some(path) = std::env::var_os("PATH") {
        dirs.extend(std::env::split_paths(&path).filter(|p| p.is_absolute()))
    }
    dirs.into_iter()
        .map(|p| p.join(&exe))
        .find(|p| p.is_file())
        .ok_or(format!("{exe} — Downloads"))
}
fn read(mut pipe: impl Read + Send + 'static) -> thread::JoinHandle<Vec<u8>> {
    thread::spawn(move || {
        let mut buf = vec![];
        let _ = (&mut pipe).take(4_000_000).read_to_end(&mut buf);
        let _ = std::io::copy(&mut pipe, &mut std::io::sink());
        buf
    })
}
fn run(
    app: AppHandle,
    name: String,
    serial: String,
    args: Vec<String>,
    output: Option<String>,
) -> R {
    let mut cmd = match name.as_str() {
        "adb" | "fastboot" | "scrcpy" => Command::new(tool(&app, &name)?),
        "drivers" => Command::new(
            Path::new(&std::env::var("SystemRoot").map_err(err)?).join("System32/pnputil.exe"),
        ),
        _ => return Err(name),
    };
    cmd.creation_flags(0x08000000).stdin(Stdio::null());
    if name == "drivers" {
        cmd.args(["/enum-devices", "/connected", "/class", "USB"]);
    } else {
        if !serial.is_empty() {
            cmd.args([if name == "scrcpy" { "--serial" } else { "-s" }, &serial]);
        } else if name == "scrcpy" && args.len() == 1 && args[0] == "--help" {
            // Capability discovery does not require a phone.
        } else if !matches!(
            args.first().map(String::as_str),
            Some("devices" | "connect" | "pair" | "version" | "--version" | "disconnect")
        ) {
            return Err("Select device".into());
        }
        cmd.args(&args);
    }
    if name == "scrcpy" {
        if !serial.is_empty() {
            cmd.env("ADB", tool(&app, "adb")?);
        }
        cmd.current_dir(tool(&app, &name)?.parent().unwrap());
    }
    let mut child = cmd
        .stderr(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(err)?;
    let _registration = if name == "scrcpy" {
        desktop::register(child.id(), &serial, &args)
    } else { None };
    let transfer = matches!(args.first().map(String::as_str), Some("flash" | "sideload"));
    let stream = child.stderr.take().unwrap();
    let stderr = if transfer {
        let handle = app.clone();
        thread::spawn(move || {
            use std::io::BufRead;
            let mut buffer = Vec::new();
            for line in std::io::BufReader::new(stream)
                .split(b'\n')
                .map_while(Result::ok)
            {
                if buffer.len() < 1000000 {
                    buffer.extend_from_slice(&line);
                    buffer.push(10);
                }
                firmware::stage(&handle, &String::from_utf8_lossy(&line));
            }
            buffer
        })
    } else {
        read(stream)
    };

    let file = if let Some(path) = output {
        let stdout = child.stdout.take().unwrap();
        Some(thread::spawn(move || {
            let mut f = fs::File::create(path)?;
            std::io::copy(&mut std::io::BufReader::new(stdout), &mut f)
        }))
    } else {
        None
    };
    let out = child.stdout.take().map(read);
    let start = Instant::now();
    let limit = match args.first().map(String::as_str) {
        Some("pull" | "push" | "install") => 1800,
        _ => 45,
    };
    let status = loop {
        if let Some(s) = child.try_wait().map_err(err)? {
            break s;
        }
        if (name != "scrcpy" || serial.is_empty()) && !transfer && start.elapsed().as_secs() > limit {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Timeout".into());
        }
        thread::sleep(Duration::from_millis(60));
    };
    if let Some(f) = file {
        f.join().unwrap().map_err(err)?;
    }
    let bytes = out.map(|x| x.join().unwrap()).unwrap_or_default();
    let msg = format!(
        "{}{}",
        String::from_utf8_lossy(&bytes),
        String::from_utf8_lossy(&stderr.join().unwrap())
    )
    .trim()
    .to_string();
    if status.success() {
        Ok(msg)
    } else {
        Err(if msg.is_empty() {
            status.to_string()
        } else {
            msg
        })
    }
}
#[tauri::command]
async fn execute(
    app: AppHandle,
    name: String,
    serial: String,
    args: Vec<String>,
    output: Option<String>,
) -> R {
    tauri::async_runtime::spawn_blocking(move || {
        let _active = update::ACTIVE.try_read().map_err(|_| "Updating")?;
        if name == "adb" && args.first().is_some_and(|a| a == "sideload") {
            return Err("Use Flash Center for OTA".into());
        }
        let _lock = if name == "fastboot" {
            match args.first().map(String::as_str) {
                Some("devices" | "reboot" | "reboot-bootloader") if args.len() == 1 => (),
                Some("getvar") if args.len() == 2 && !args[1].starts_with('-') => (),
                _ => return Err("Use Flash Center for partition writes".into()),
            }
            Some(port()?)
        } else {
            None
        };
        run(app, name, serial, args, output)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
fn locate(app: AppHandle, name: String, path: Option<String>) -> R {
    if !matches!(name.as_str(), "adb" | "fastboot" | "scrcpy") {
        return Err(name);
    }
    let root = base(&app);
    if let Some(p) = path {
        let _lock = port()?;
        if name == "adb" && !Path::new(&p).join("fastboot.exe").is_file() {
            return Err("fastboot.exe ?".into());
        }
        if !Path::new(&p).join(format!("{name}.exe")).is_file() {
            return Err(format!("{name}.exe ?"));
        }
        fs::create_dir_all(&root).map_err(err)?;
        fs::write(root.join(format!("{name}.path")), p).map_err(err)?;
    }
    Ok(tool(&app, &name)?.display().to_string())
}
static TRANSFER: std::sync::Mutex<u8> = std::sync::Mutex::new(0);
static WAKE: std::sync::Condvar = std::sync::Condvar::new();
#[tauri::command]
fn transfer_control(state: u8) -> Result<(), String> {
    if state > 2 {
        return Err("Invalid action".into());
    }
    *TRANSFER.lock().map_err(err)? = state;
    WAKE.notify_all();
    Ok(())
}
fn download(app: AppHandle, id: String) -> R {
    transfer_control(0)?;
    let _lock = port()?;
    let present = match id.as_str() {
        "platform-tools" => tool(&app, "adb").is_ok() && tool(&app, "fastboot").is_ok(),
        "scrcpy" => tool(&app, "scrcpy").is_ok(),
        _ => false,
    };
    if present {
        return Ok("Tools detected · memakai instalasi yang tersedia".into());
    }
    let client = reqwest::blocking::Client::builder()
        .user_agent(concat!("NusantaraForge/", env!("CARGO_PKG_VERSION")))
        .https_only(true)
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(err)?;
    let root = base(&app);
    fs::create_dir_all(&root).map_err(err)?;
    let mut digest = None;
    let (url, filename) = if id == "platform-tools" {
        (
            "https://dl.google.com/android/repository/platform-tools-latest-windows.zip"
                .to_string(),
            "platform-tools.zip".to_string(),
        )
    } else {
        let repo = match id.as_str() {
            "scrcpy" => "Genymobile/scrcpy",
            "Magisk" => "topjohnwu/Magisk",
            "KernelSU" => "tiann/KernelSU",
            _ => return Err(id),
        };
        let data: Value = client
            .get(format!(
                "https://api.github.com/repos/{repo}/releases/latest"
            ))
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(err)?
            .json()
            .map_err(err)?;
        let a = data["assets"]
            .as_array()
            .and_then(|arr| {
                arr.iter().find(|a| {
                    let n = a["name"].as_str().unwrap_or("").to_lowercase();
                    if id == "scrcpy" {
                        n.starts_with("scrcpy-win64-") && n.ends_with(".zip")
                    } else {
                        n.starts_with(&id.to_lowercase()) && n.ends_with(".apk")
                    }
                })
            })
            .ok_or("Release asset unavailable")?;
        let url = a["browser_download_url"].as_str().ok_or("URL")?;
        if !url.starts_with(&format!("https://github.com/{repo}/releases/download/")) {
            return Err("URL".into());
        }
        digest = a["digest"].as_str().map(String::from);
        (
            url.to_string(),
            if id == "scrcpy" {
                "scrcpy.zip".into()
            } else {
                format!("{id}.apk")
            },
        )
    };
    let mut response = client
        .get(url)
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?;
    let total = response.content_length().unwrap_or(0);
    let tmp = root.join(format!("{filename}.part"));
    let mut f = fs::File::create(&tmp).map_err(err)?;
    let mut hash = Sha256::new();
    let mut buf = [0; 65536];
    let mut size = 0;
    loop {
        {
            let state = WAKE
                .wait_while(TRANSFER.lock().map_err(err)?, |flag| *flag == 1)
                .map_err(err)?;
            if *state == 2 {
                drop(f);
                let _ = fs::remove_file(tmp);
                return Err("Download cancelled".into());
            }
        }
        let n = response.read(&mut buf).map_err(err)?;
        if n == 0 {
            break;
        }
        f.write_all(&buf[..n]).map_err(err)?;
        hash.update(&buf[..n]);
        size += n as u64;
        let _ = app.emit("progress", json!([size, total]));
    }
    drop(f);
    if size == 0 || total > 0 && size != total {
        return Err("Incomplete download".into());
    }
    let sha = format!("sha256:{:x}", hash.finalize());
    if digest.is_some_and(|v| v != sha) {
        return Err("SHA-256 mismatch".into());
    }
    let dest = root.join(filename);
    fs::rename(tmp, &dest).map_err(err)?;
    if dest.extension().unwrap() == "apk" {
        return Ok(format!("{}\n{sha}", dest.display()));
    }
    let mut zip = zip::ZipArchive::new(fs::File::open(&dest).map_err(err)?).map_err(err)?;
    let stage = root.join(format!("{id}.new"));
    if stage.exists() {
        fs::remove_dir_all(&stage).map_err(err)?
    }
    fs::create_dir(&stage).map_err(err)?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(err)?;
        if !entry.is_file() {
            continue;
        }
        let p = entry.enclosed_name().ok_or("Unsafe path")?;
        if p.components().count() != 2 {
            continue;
        }
        let mut file = fs::File::create(stage.join(p.file_name().ok_or("file")?)).map_err(err)?;
        std::io::copy(&mut entry, &mut file).map_err(err)?;
    }
    let names = if id == "scrcpy" {
        vec!["scrcpy"]
    } else {
        vec!["adb", "fastboot"]
    };
    for n in &names {
        if !stage.join(format!("{n}.exe")).exists() {
            return Err(format!("Missing {n}"));
        }
    }
    let target = root.join(&id);
    let old = root.join(format!("{id}.old"));
    if old.exists() {
        fs::remove_dir_all(&old).map_err(err)?
    }
    if target.exists() {
        fs::rename(&target, &old).map_err(err)?
    }
    if let Err(e) = fs::rename(stage, &target) {
        let _ = fs::rename(old, target);
        return Err(err(e));
    }
    for n in names {
        let _ = fs::remove_file(root.join(format!("{n}.path")));
    }
    Ok(format!("{}\n{sha}", target.display()))
}
#[tauri::command]
async fn fetch_tool(app: AppHandle, id: String) -> R {
    tauri::async_runtime::spawn_blocking(move || download(app, id))
        .await
        .map_err(err)?
}
mod release;
mod swap;
mod update;
fn main() {
    if update::helper() {
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            locate,
            execute,
            display::forge_catalog,
            display::forge_start,
            display::forge_poll,
            desktop::desktop_window,
            desktop::desktop_tile,
            fetch_tool,
            flash_image,
            drivers::driver_action,
            drivers::vendor_link,
            firmware::firmware,
            firmware::partitions,
            ai::ai_ask,
            lab::inspect_local,
            lab::notify_done,
            transfer_control,
            rescue::rescue_usb,
            update::upgrade,
            update::forge_ready,
            update::official_release,
            update::official_package,
            update::open_releases
        ])
        .on_window_event(|_, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if PORT.try_lock().is_err() {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Forge");
}

mod ai;
mod desktop;
mod display;
mod checks;
mod drivers;
mod firmware;
mod lab;
mod rescue;
static PORT: std::sync::Mutex<()> = std::sync::Mutex::new(());
fn port() -> Result<std::sync::MutexGuard<'static, ()>, String> {
    PORT.try_lock()
        .map_err(|_| "Fastboot busy — tunggu proses selesai".into())
}
fn inspect(
    app: AppHandle,
    serial: String,
    part: String,
    path: String,
    expected: Option<Value>,
    phrase: String,
) -> Result<Value, String> {
    use std::os::windows::fs::OpenOptionsExt;
    let _lock = port()?;
    if serial.is_empty() || serial.chars().any(char::is_whitespace) || serial.starts_with('-') {
        return Err("Select Fastboot device".into());
    }
    let fb = |args: Vec<String>| run(app.clone(), "fastboot".into(), serial.clone(), args, None);
    let var = |k: &str| checks::value(&fb(vec!["getvar".into(), k.into()])?, k);
    let devices = run(
        app.clone(),
        "fastboot".into(),
        String::new(),
        vec!["devices".into()],
        None,
    )?;
    if devices
        .lines()
        .filter(|l| {
            l.split_whitespace()
                .take(2)
                .eq([serial.as_str(), "fastboot"])
        })
        .count()
        != 1
    {
        return Err("Fastboot device disconnected or ambiguous".into());
    }
    checks::target(&part, "no", "")?;
    if var("unlocked")? != "yes" {
        return Err("Bootloader locked or unknown".into());
    }
    let product = var("product")?;
    let slotted = var(&format!("has-slot:{part}"))?;
    let slot = if slotted == "yes" {
        var("current-slot")?
    } else {
        String::new()
    };
    let target = checks::target(&part, &slotted, &slot)?;
    let capacity = checks::size(&var(&format!("partition-size:{target}"))?)?;
    let image = Path::new(&path);
    if !image.is_absolute() || !image.is_file() || !path.to_ascii_lowercase().ends_with(".img") {
        return Err("Select local .img".into());
    }
    let filename = image
        .file_stem()
        .unwrap_or_default()
        .to_string_lossy()
        .to_lowercase();
    checks::filename(&filename, &part, &target)?;
    // Keep a read-only share open until fastboot exits to prevent replacement on Windows.
    let mut f = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(image)
        .map_err(err)?;
    let length = f.metadata().map_err(err)?.len();
    let mut h = [0; 64];
    f.read_exact(&mut h).map_err(err)?;
    checks::header(&part, &h, length, capacity)?;
    firmware::stage(&app, "SHA-256");
    let sha = firmware::hash(&app, &mut f, length)?;
    let plan = json!({"serial":serial,"product":product,"target":target,"length":length,"capacity":capacity,"sha":sha,"path":path,"tool":tool(&app,"fastboot")?});
    if let Some(previous) = expected {
        if previous != plan || phrase != format!("FLASH {target}") {
            return Err("Plan changed. Check again.".into());
        }
        firmware::stage(&app, "Fastboot flash");
        let result = fb(vec!["flash".into(), target, path.clone()])?;
        if result.contains("FAILED") || !result.contains("OKAY") {
            return Err(format!("Unconfirmed result · periksa log\n{result}"));
        }
        return Ok(json!({"log":result}));
    }
    Ok(plan)
}
#[tauri::command]
async fn flash_image(
    app: AppHandle,
    serial: String,
    part: String,
    path: String,
    expected: Option<Value>,
    phrase: String,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || inspect(app, serial, part, path, expected, phrase))
        .await
        .map_err(err)?
}
