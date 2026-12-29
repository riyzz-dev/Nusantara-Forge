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
        .user_agent("NusantaraForge/0.3.0")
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
