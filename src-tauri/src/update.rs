use super::{release::*, swap::side, *};
pub static ACTIVE: std::sync::RwLock<()> = std::sync::RwLock::new(());
fn exe() -> Res<PathBuf> {
    std::env::current_exe().map_err(err)
}
fn client() -> Res<reqwest::blocking::Client> {
    reqwest::blocking::Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(300))
        .user_agent("NusantaraForge/0.3.1")
        .build()
        .map_err(err)
}
fn source(repo_name: &str, folder: &str, file: &str) -> Res<Box<dyn Read>> {
    if !folder.is_empty() {
        let dir = Path::new(folder);
        if !dir.is_absolute() {
            return Err("Invalid folder".into());
        }
        return Ok(Box::new(fs::File::open(dir.join(file)).map_err(err)?));
    }
    if !repo(repo_name) {
        return Err("GitHub: owner/repo".into());
    }
    let url = format!("https://github.com/{repo_name}/releases/latest/download/{file}");
    let mut r = client()?.get(url);
    if file == "forge.json" {
        r = r.timeout(Duration::from_secs(20))
    }
    Ok(Box::new(
        r.send().and_then(|r| r.error_for_status()).map_err(err)?,
    ))
}
fn process(
    app: AppHandle,
    repo: String,
    folder: String,
    key: String,
    expected: Option<Value>,
) -> Res<Value> {
    let mut bytes = Vec::new();
    source(&repo, &folder, "forge.json")?
        .take(8193)
        .read_to_end(&mut bytes)
        .map_err(err)?;
    if bytes.len() > 8192 {
        return Err("Manifest too large".into());
    }
    let m: Value = serde_json::from_slice(&bytes).map_err(err)?;
    verify(&m, &key)?;
    let newer = version(m["version"].as_str().unwrap())? > version(env!("CARGO_PKG_VERSION"))?;
    let Some(expected) = expected else {
        return Ok(json!({"newer":newer,"manifest":m}));
    };
    if !newer || expected != m {
        return Err("Release changed. Check again.".into());
    }
    let _exclusive = ACTIVE
        .try_write()
        .map_err(|_| "Close Android Desktop and wait for active tasks")?;
    let _port = port()?;
    let path = exe()?;
    let tmp = side(&path, ".next");
    let mut input = source(&repo, &folder, "forge-update.exe")?;
    let mut out = fs::File::create(&tmp).map_err(err)?;
    let mut hash = Sha256::new();
    let mut buf = [0; 65536];
    let mut done = 0u64;
    let total = m["size"].as_u64().unwrap();
    let start = Instant::now();
    let mut last = start;
    loop {
        let n = input.read(&mut buf).map_err(err)?;
        if n == 0 {
            break;
        }
        done += n as u64;
        if done > total {
            return Err("Size mismatch".into());
        }
        out.write_all(&buf[..n]).map_err(err)?;
        hash.update(&buf[..n]);
        if last.elapsed().as_millis() > 120 || done == total {
            let _ = app.emit(
                "forge-progress",
                json!([
                    done,
                    total,
                    done as f64 / start.elapsed().as_secs_f64().max(0.001)
                ]),
            );
            last = Instant::now()
        }
    }
    out.sync_all().map_err(err)?;
    drop(out);
    let digest = format!("{:x}", hash.finalize());
    if done != total || m["sha256"] != digest {
        let _ = fs::remove_file(tmp);
        return Err("SHA-256 mismatch".into());
    }
    install_verified(app, path, digest)
}
fn install_verified(app: AppHandle, path: PathBuf, digest: String) -> Res<Value> {
    let helper = side(&path, ".forge-helper.exe");
    fs::copy(&path, &helper).map_err(err)?;
    let _ = fs::remove_file(side(&path, ".update-status"));
    Command::new(helper)
        .arg("--forge-apply")
        .arg(digest)
        .spawn()
        .map_err(err)?;
    app.exit(0);
    Ok(Value::Null)
}
#[tauri::command]
pub async fn upgrade(
    app: AppHandle,
    repo: String,
    folder: String,
    key: String,
    expected: Option<Value>,
) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || process(app, repo, folder, key, expected))
        .await
        .map_err(err)?
}
#[tauri::command]
pub fn forge_ready() -> R {
    let p = exe()?;
    if std::env::args().nth(1).as_deref() == Some("--forge-health") {
        fs::write(side(&p, ".ready"), std::process::id().to_string()).map_err(err)?;
        return Ok("OK".into());
    }
    let file = side(&p, ".update-status");
    let s = fs::read_to_string(&file).unwrap_or_default();
    let _ = fs::remove_file(file);
    let _ = fs::remove_file(side(&p, ".forge-helper.exe"));
    Ok(s)
}
pub fn helper() -> bool {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() != Some("--forge-apply") {
        return false;
    }
    let Some(digest) = args.next() else {
        return true;
    };
    let Ok(h) = exe() else { return true };
    let Some(name) = h
        .file_name()
        .and_then(|n| n.to_str())
        .and_then(|n| n.strip_suffix(".forge-helper.exe"))
    else {
        return true;
    };
    if !name.to_lowercase().ends_with(".exe") {
        return true;
    }
    let p = h.with_file_name(name);
    let check = |path: &Path| {
        let Ok(mut f) = fs::File::open(path) else {
            return false;
        };
        let mut hash = Sha256::new();
        std::io::copy(&mut f, &mut hash).is_ok() && format!("{:x}", hash.finalize()) == digest
    };
    thread::sleep(Duration::from_millis(1200));
    if let Err(e) = swap::replace(&p, check, Duration::from_secs(45)) {
        let _ = fs::write(side(&p, ".update-status"), e);
    }
    true
}

// A public release may be announced even before the publisher configures signing.
// This read-only check never supplies an executable to the installer.
#[tauri::command]
pub async fn official_release() -> R {
    tauri::async_runtime::spawn_blocking(|| {
        let response = client()?
            .get("https://api.github.com/repos/riyzz-dev/Nusantara-Forge/releases/latest")
            .timeout(Duration::from_secs(18))
            .send()
            .map_err(err)?;
        if response.status().as_u16() == 404 {
            return Ok(String::new());
        }
        let data: Value = response
            .error_for_status()
            .map_err(err)?
            .json()
            .map_err(err)?;
        let tag = data["tag_name"].as_str().ok_or("Missing release tag")?;
        let value = tag.strip_prefix('v').unwrap_or(tag);
        version(value)?;
        Ok(value.to_owned())
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub fn open_releases() -> R {
    Command::new(Path::new(&std::env::var("SystemRoot").map_err(err)?).join("explorer.exe"))
        .arg("https://github.com/riyzz-dev/Nusantara-Forge/releases")
        .spawn()
        .map_err(err)?;
    Ok(String::new())
}

// Optional interactive install for the built-in GitHub source only.
// Custom sources still require a signed manifest and never fall back here.
fn official(app: AppHandle, requested: String, expected: Option<Value>) -> Res<Value> {
    if version(&requested)? <= version(env!("CARGO_PKG_VERSION"))? {
        return Err("No newer release".into());
    }
    let c = client()?;
    let data: Value = c
        .get("https://api.github.com/repos/riyzz-dev/Nusantara-Forge/releases/latest")
        .timeout(Duration::from_secs(20))
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?
        .json()
        .map_err(err)?;
    let tag = format!("v{requested}");
    if data["tag_name"] != tag
        || data["draft"] != false
        || data["prerelease"] != false
        || data["immutable"] != true
    {
        return Err(
            "Perlu rilis Stable immutable. Gunakan GitHub Releases atau sumber bertanda tangan."
                .into(),
        );
    }
    let name = format!("Nusantara-Forge-Portable-{requested}-x64.zip");
    let url =
        format!("https://github.com/riyzz-dev/Nusantara-Forge/releases/download/{tag}/{name}");
    let asset = data["assets"]
        .as_array()
        .and_then(|a| {
            a.iter().find(|x| {
                x["name"] == name && x["browser_download_url"] == url && x["state"] == "uploaded"
            })
        })
        .ok_or("Missing portable package")?;
    let sha = asset["digest"]
        .as_str()
        .and_then(|v| v.strip_prefix("sha256:"))
        .ok_or("Missing GitHub SHA-256")?;
    hex::<32>(sha)?;
    let size = asset["size"]
        .as_u64()
        .filter(|v| (1024..=64_000_000).contains(v))
        .ok_or("Invalid size")?;
    let plan = json!({"version":requested,"sha256":sha,"size":size,"id":asset["id"]});
    let Some(approved) = expected else {
        return Ok(plan);
    };
    if approved != plan {
        return Err("Release changed".into());
    }
    let _lock = ACTIVE
        .try_write()
        .map_err(|_| "Close active sessions first")?;
    let _port = port()?;
    let mut input = c
        .get(url)
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?
        .take(size + 1);
    let mut bytes = Vec::with_capacity(size as usize);
    let mut buf = [0u8; 65536];
    let start = Instant::now();
    loop {
        let n = input.read(&mut buf).map_err(err)?;
        if n == 0 {
            break;
        }
        bytes.extend_from_slice(&buf[..n]);
        let _ = app.emit(
            "forge-progress",
            json!([
                bytes.len(),
                size,
                bytes.len() as f64 / start.elapsed().as_secs_f64().max(0.001)
            ]),
        );
    }
    if bytes.len() as u64 != size || format!("{:x}", Sha256::digest(&bytes)) != sha {
        return Err("GitHub SHA-256 mismatch".into());
    }
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(err)?;
    let entry = zip.by_name("Nusantara-Forge.exe").map_err(err)?;
    let length = entry.size();
    if !(1024..=120_000_000).contains(&length) {
        return Err("Invalid executable size".into());
    }
    let mut binary = Vec::new();
    entry
        .take(length + 1)
        .read_to_end(&mut binary)
        .map_err(err)?;
    if binary.len() as u64 != length || !binary.starts_with(b"MZ") {
        return Err("Invalid Windows package".into());
    }
    let path = exe()?;
    let tmp = side(&path, ".next");
    if tmp.is_symlink() {
        return Err("Invalid update target".into());
    }
    let mut out = fs::File::create(tmp).map_err(err)?;
    out.write_all(&binary).map_err(err)?;
    out.sync_all().map_err(err)?;
    drop(out);
    install_verified(app, path, format!("{:x}", Sha256::digest(&binary)))
}
#[tauri::command]
pub async fn official_package(
    app: AppHandle,
    requested: String,
    expected: Option<Value>,
) -> Res<Value> {
    tauri::async_runtime::spawn_blocking(move || official(app, requested, expected))
        .await
        .map_err(err)?
}
