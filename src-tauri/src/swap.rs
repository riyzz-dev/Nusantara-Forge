// Only replace the launcher. The tools, user profile and loader stay in place.
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    thread,
    time::{Duration, Instant},
};
pub fn side(exe: &Path, suffix: &str) -> PathBuf {
    let mut s = exe.as_os_str().to_os_string();
    s.push(suffix);
    s.into()
}
fn retry(src: &Path, dst: &Path) -> std::io::Result<()> {
    let start = Instant::now();
    loop {
        match fs::rename(src, dst) {
            Err(_) if start.elapsed() < Duration::from_secs(15) => {
                thread::sleep(Duration::from_millis(200))
            }
            result => return result,
        }
    }
}
pub fn replace(
    exe: &Path,
    verify: impl Fn(&Path) -> bool,
    timeout: Duration,
) -> Result<(), String> {
    let stage = side(exe, ".next");
    let old = side(exe, ".previous");
    let flag = side(exe, ".ready");
    let status = side(exe, ".update-status");
    if !verify(&stage) {
        return Err("Invalid staged update".into());
    }
    if flag.exists() {
        fs::remove_file(&flag).map_err(|e| e.to_string())?
    }
    retry(exe, &old).map_err(|e| e.to_string())?;
    let mut ok = false;
    if retry(&stage, exe).is_ok() && verify(exe) {
        if let Ok(mut child) = Command::new(exe).arg("--forge-health").spawn() {
            let timer = Instant::now();
            while timer.elapsed() < timeout {
                if !matches!(child.try_wait(), Ok(None)) {
                    break;
                }
                if fs::read_to_string(&flag).ok() == Some(child.id().to_string()) {
                    ok = true;
                    break;
                }
                thread::sleep(Duration::from_millis(150));
            }
            if !ok {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
    let _ = fs::remove_file(flag);
    if ok {
        let _ = fs::write(status, "OK");
        return Ok(());
    }
    retry(&old, exe).map_err(|e| format!("Restore failed: {e}. Backup: {}", old.display()))?;
    let _ = fs::write(status, "ROLLBACK");
    Command::new(exe).spawn().map_err(|e| e.to_string())?;
    Ok(())
}
#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    fn script(p: &Path, s: &str) {
        fs::write(p, format!("#!/bin/sh\n{s}\n")).unwrap();
        fs::set_permissions(p, fs::Permissions::from_mode(0o700)).unwrap()
    }
    #[test]
    fn lifecycle() {
        let dir = std::env::temp_dir().join(format!("forge-test-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let exe = dir.join("Forge test.exe");
        let next = side(&exe, ".next");
        script(&exe, "exit 0");
        let original = fs::read(&exe).unwrap();
        script(&next, "exit 1");
        assert!(replace(&exe, |_| false, Duration::from_secs(1)).is_err());
        assert_eq!(original, fs::read(&exe).unwrap());
        replace(&exe, |_| true, Duration::from_secs(1)).unwrap();
        assert_eq!(original, fs::read(&exe).unwrap());
        script(&next, "sleep 1");
        replace(&exe, |_| true, Duration::from_millis(250)).unwrap();
        assert_eq!(original, fs::read(&exe).unwrap());
        // A rollback may still be starting the previous script at the same path.
        // Only the launch being checked should signal readiness, as Forge does.
        script(
            &next,
            r#"[ "$1" = "--forge-health" ] || exit 0
printf %s $$ > "$0.ready"
sleep 1"#,
        );
        replace(&exe, |_| true, Duration::from_secs(3)).unwrap();
        assert_eq!(original, fs::read(side(&exe, ".previous")).unwrap());
        assert_ne!(original, fs::read(&exe).unwrap());
        fs::remove_dir_all(dir).unwrap()
    }
}
