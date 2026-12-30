use super::*;
fn system(file: &str) -> Result<PathBuf, String> {
    Ok(Path::new(&std::env::var("SystemRoot").map_err(err)?)
        .join("System32")
        .join(file))
}
#[tauri::command]
pub fn vendor_link(id: String) -> R {
    let url=match id.as_str(){
 "orangefox"=>"https://orangefox.download/",
 "twrp"=>"https://twrp.me/Devices/",
 "lineage"=>"https://wiki.lineageos.org/devices/",
 "gsi"=>"https://developer.android.com/topic/generic-system-image/releases",
 "forge"=>"https://github.com/riyzz-dev/Nusantara-Forge",
 "sdk"=>"https://developer.android.com/tools/apksigner",
 "carlcare"=>"https://service.carlcare.com/id/contact/",
 "mi-support"=>"https://www.mi.co.id/id/support/",
 "samsung-support"=>"https://www.samsung.com/id/support/model/smart-switch/",
 "pixel-ota"=>"https://developers.google.com/android/ota",
 "motorola-support"=>"https://en-us.support.motorola.com/app/softwarefix",
 "google"=>"https://developer.android.com/studio/run/win-usb",
 "samsung"=>"https://developer.samsung.com/android-usb-driver",
 "xiaomi"=>"https://web.vip.miui.com/page/info/mio/mio/detail?postId=18464849&app_version=dev.20051",
 "windows"=>"ms-settings:windowsupdate-optionalupdates",
 "motorola"=>"https://en-us.support.motorola.com/app/usb-drivers",
 "huawei"=>"https://consumer.huawei.com/en/support/",
 "infinix"=>"https://www.infinixmobility.com/support",
 "oppo"=>"https://support.oppo.com/",
 "vivo"=>"https://www.vivo.com/en/support",
 "realme"=>"https://www.realme.com/global/support",
 "oem"=>"https://developer.android.com/studio/run/oem-usb",
 _=>return Err("Unknown source".into())};
    Command::new(system("..\\explorer.exe")?)
        .arg(url)
        .spawn()
        .map_err(err)?;
    Ok(String::new())
}
fn google(app: &AppHandle, folder: &str) -> R {
    let root = Path::new(folder);
    if !root.is_absolute() || !root.is_dir() {
        return Err("Select download folder".into());
    }
    let dest = root.join("Forge-Google-USB-r13");
    let file = dest.join("usb_driver/android_winusb.inf");
    let mut r = reqwest::blocking::Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(150))
        .build()
        .map_err(err)?
        .get("https://dl.google.com/android/repository/usb_driver_r13-windows.zip")
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?;
    let mut buf = Vec::with_capacity(8682039);
    let mut block = [0; 65536];
    loop {
        let n = r.read(&mut block).map_err(err)?;
        if n == 0 {
            break;
        }
        buf.extend_from_slice(&block[..n]);
        if buf.len() > 8682039 {
            return Err("Size mismatch".into());
        }
        let _ = app.emit("driver-progress", buf.len());
    }
    if format!("{:x}", Sha256::digest(&buf))
        != "360b01d3dfb6c41621a3a64ae570dfac2c9a40cca1b5a1f136ae90d02f5e9e0b"
    {
        return Err("Google driver SHA-256 mismatch".into());
    }
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(buf)).map_err(err)?;
    fs::create_dir(&dest).map_err(|e| format!("{} · {e}", dest.display()))?;
    zip.extract(dest).map_err(err)?;
    Ok(file.to_string_lossy().into_owned())
}
#[tauri::command]
pub async fn driver_action(
    app: AppHandle,
    action: String,
    device: String,
    path: String,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _active = update::ACTIVE.try_read().map_err(|_| "Updating")?;
        let _guard = if action == "scan" {
            None
        } else {
            Some(port()?)
        };
        if action == "google" {
            return google(&app, &path).map(Value::String);
        }
        if !matches!(
            action.as_str(),
            "scan" | "install" | "backup" | "updates" | "windows"
        ) {
            return Err("Driver action".into());
        }
        let out = Command::new(system("WindowsPowerShell/v1.0/powershell.exe")?)
            .creation_flags(0x08000000)
            .args([
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                include_str!("drivers.ps1"),
            ])
            .env("FORGE_ACTION", action)
            .env("FORGE_DEVICE", device)
            .env("FORGE_PATH", path)
            .stdin(Stdio::null())
            .output()
            .map_err(err)?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        serde_json::from_slice(&out.stdout).map_err(err)
    })
    .await
    .map_err(err)?
}
