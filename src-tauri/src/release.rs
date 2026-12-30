use ed25519_dalek::{Signature, VerifyingKey};
use serde_json::Value;
pub type Res<T> = Result<T, String>;
pub fn version(v: &str) -> Res<[u32; 3]> {
    let mut out = [0; 3];
    let fields: Vec<_> = v.split('.').collect();
    if fields.len() != 3 {
        return Err("Expected x.y.z".into());
    }
    for (n, s) in fields.iter().enumerate() {
        out[n] = s.parse().map_err(|_| "Invalid version")?;
        if out[n].to_string() != *s {
            return Err("Invalid version".into());
        }
    }
    Ok(out)
}
// This build follows the Alpha channel. Only recognize our publisher's tag formats.
// A stable release supersedes beta and alpha of the same numeric version.
pub fn announcement(items: &[Value], current: &str) -> Res<Value> {
    let installed = (version(current)?, 0u8);
    let best = items
        .iter()
        .filter_map(|item| {
            if item["draft"] != false {
                return None;
            }
            let tag = item["tag_name"].as_str()?.strip_prefix('v')?;
            let (number, rank) = match tag.split_once('-') {
                Some((n, "alpha")) if item["prerelease"] == true => (n, 0u8),
                Some((n, "beta")) if item["prerelease"] == true => (n, 1),
                None if item["prerelease"] == false => (tag, 2),
                _ => return None,
            };
            let order = (version(number).ok()?, rank);
            if order <= installed {
                return None;
            }
            let direct = rank == 2 && order.0 > installed.0 && item["immutable"] == true;
            Some((order, tag, direct))
        })
        .max_by_key(|entry| entry.0);
    Ok(match best {
        Some((_, tag, direct)) => serde_json::json!({"version": tag, "direct": direct}),
        None => Value::Null,
    })
}

pub fn repo(s: &str) -> bool {
    let parts: Vec<_> = s.split('/').collect();
    parts.len() == 2
        && parts.iter().all(|p| {
            !p.is_empty()
                && *p != "."
                && *p != ".."
                && p.len() <= 100
                && p.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
        })
}
pub fn hex<const N: usize>(v: &str) -> Res<[u8; N]> {
    if v.len() != 2 * N || !v.is_ascii() {
        return Err("Invalid hex length".into());
    }
    let mut out = [0; N];
    for (i, b) in out.iter_mut().enumerate() {
        *b = u8::from_str_radix(&v[2 * i..2 * i + 2], 16).map_err(|_| "Invalid hex")?
    }
    Ok(out)
}
pub fn verify(m: &Value, key: &str) -> Res<()> {
    let v = m["version"].as_str().ok_or("Version ?")?;
    version(v)?;
    let sha = m["sha256"].as_str().ok_or("SHA-256 ?")?;
    hex::<32>(sha)?;
    let size = m["size"]
        .as_u64()
        .filter(|n| (1024..=200_000_000).contains(n))
        .ok_or("Size ?")?;
    let sig = Signature::from_bytes(&hex(m["signature"].as_str().ok_or("Signature ?")?)?);
    let pk = VerifyingKey::from_bytes(&hex(key)?).map_err(|_| "Invalid public key")?;
    pk.verify_strict(
        format!("NusantaraForge/windows-x64/{v}/{size}/{sha}").as_bytes(),
        &sig,
    )
    .map_err(|_| "Invalid release signature".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn alpha_announcements() {
        use serde_json::json;
        let row = |tag: &str, pre: bool, draft: bool| {
            json!({
                "tag_name":tag, "draft":draft, "prerelease":pre, "immutable":true
            })
        };
        let mut items = vec![
            row("v0.3.2-alpha", true, false),
            row("v0.4.0", false, true),
            row("v0.5.0-rc", true, false),
            row("v0.2.2", false, false),
        ];
        assert!(announcement(&items, "0.3.2").unwrap().is_null());
        items.push(row("v0.3.2", false, false));
        assert_eq!(announcement(&items, "0.3.2").unwrap()["direct"], false);
        items.push(row("v0.3.10-alpha", true, false));
        items.push(row("v0.3.9", false, false));
        assert_eq!(
            announcement(&items, "0.3.2").unwrap(),
            json!({"version":"0.3.10-alpha","direct":false})
        );
        items.push(row("v0.3.10", false, false));
        assert_eq!(announcement(&items, "0.3.2").unwrap()["direct"], true);
        items.last_mut().unwrap()["immutable"] = json!(false);
        assert_eq!(announcement(&items, "0.3.2").unwrap()["direct"], false);
    }
    #[test]
    fn fields() {
        assert!(version("0.10.0").unwrap() > version("0.9.1").unwrap());
        assert!(version("0.2.3.exe").is_err());
        assert!(repo("riyzz/forge"));
        assert!(!repo("../x"));
        assert!(!repo("a/b?url"))
    }
    #[test]
    fn signed() {
        // Test-only public key and a manifest produced by scripts/release.mjs.
        let key = "43776347e083373685e090f0ae2dcb811ef461b7eff6141a33a0075bd1066e6e";
        let mut m:Value=serde_json::from_str(r#"{
  "version": "0.2.1",
  "size": 33497600,
  "sha256": "fdb4e9963fbcbf573f7eec5dfa03e2a1003d1bd17c989e550fada0d057d23eee",
  "signature": "857625d3543279b15c7204668ae82ad6a56e9ba25fd077a62afb41393d07099dd269a3e2baa60ce8ed26146eb38f7a749ebf741c4ad53a9e92e71a9c8e32f60b"
}"#).unwrap();
        assert!(verify(&m, key.trim()).is_ok());
        m["size"] = Value::from(222222);
        assert!(verify(&m, key.trim()).is_err())
    }
}
