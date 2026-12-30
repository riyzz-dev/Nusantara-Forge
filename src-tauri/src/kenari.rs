// A per-user, non-roaming Windows credential. Never send its value through IPC.
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_NOT_FOUND},
    Security::Credentials::{
        CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
        CRED_TYPE_GENERIC,
    },
};

const TARGET: &str = "id.riyzz.nusantaraforge/kenari.id";
pub const URL: &str = "https://kenari.id/v1/chat/completions";
pub const MODEL: &str = "kenari-free";

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}

fn missing() -> Result<(), String> {
    // Call immediately after the failing Windows operation.
    let code = unsafe { GetLastError() };
    if code == ERROR_NOT_FOUND {
        Ok(())
    } else {
        Err(format!("Windows Credential Manager ({code})"))
    }
}

fn read(target: &str) -> Result<Option<String>, String> {
    let target = wide(target);
    let mut ptr = std::ptr::null_mut();
    // CredReadW owns the entire output buffer until we call CredFree.
    unsafe {
        if CredReadW(target.as_ptr(), CRED_TYPE_GENERIC, 0, &mut ptr) == 0 {
            missing()?;
            return Ok(None);
        }
        let cred = &*ptr;
        let len = cred.CredentialBlobSize as usize;
        let key = if cred.CredentialBlob.is_null() || !(1..=1024).contains(&len) {
            None
        } else {
            let bytes = std::slice::from_raw_parts(cred.CredentialBlob, len);
            std::str::from_utf8(bytes).ok().map(str::to_owned)
        };
        CredFree(ptr.cast());
        key.map(Some)
            .ok_or_else(|| "Invalid Kenari credential".to_string())
    }
}

fn write(target: &str, key: String) -> Result<(), String> {
    if !key.starts_with("kn-")
        || !(12..=1024).contains(&key.len())
        || !key.bytes().all(|c| c.is_ascii_graphic())
    {
        return Err("Invalid Kenari API key".into());
    }
    let mut target = wide(target);
    let mut user = wide("Kenari");
    let mut bytes = key.into_bytes();
    let cred = CREDENTIALW {
        Type: CRED_TYPE_GENERIC,
        TargetName: target.as_mut_ptr(),
        UserName: user.as_mut_ptr(),
        CredentialBlobSize: bytes.len() as u32,
        CredentialBlob: bytes.as_mut_ptr(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    // Windows copies these buffers during the call.
    if unsafe { CredWriteW(&cred, 0) } == 0 {
        return Err(format!("Windows Credential Manager ({})", unsafe {
            GetLastError()
        }));
    }
    Ok(())
}

fn forget(target: &str) -> Result<(), String> {
    let target = wide(target);
    if unsafe { CredDeleteW(target.as_ptr(), CRED_TYPE_GENERIC, 0) } == 0 {
        missing()?;
    }
    Ok(())
}

#[tauri::command]
pub fn kenari_key(action: String, key: Option<String>) -> Result<bool, String> {
    match action.as_str() {
        "status" => Ok(read(TARGET)?.is_some()),
        "save" => {
            write(TARGET, key.ok_or("Missing API key")?)?;
            Ok(true)
        }
        "forget" => {
            forget(TARGET)?;
            Ok(false)
        }
        _ => Err("Unsupported credential action".into()),
    }
}

pub fn saved() -> Result<String, String> {
    read(TARGET)?.ok_or_else(|| "Kenari · API key required".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credential_roundtrip() {
        let test = format!("{TARGET}/test/{}", std::process::id());
        assert!(read(&test).unwrap().is_none());
        assert!(write(&test, "invalid".into()).is_err());
        for sample in ["kn-test-example-A", "kn-test-example-B"] {
            write(&test, sample.to_owned()).unwrap();
            assert_eq!(read(&test).unwrap().as_deref(), Some(sample));
        }
        forget(&test).unwrap();
        forget(&test).unwrap();
        assert!(read(&test).unwrap().is_none());
    }
}
