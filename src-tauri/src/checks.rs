// Pure checks, testable without a USB device.
pub fn value(output: &str, key: &str) -> Result<String, String> {
    let prefix = format!("{key}:");
    let mut hits = output
        .lines()
        .filter_map(|line| {
            line.trim()
                .trim_start_matches("(bootloader)")
                .trim()
                .strip_prefix(&prefix)
        })
        .map(str::trim)
        .filter(|v| !v.is_empty());
    let v = hits
        .next()
        .ok_or(format!("Missing fastboot variable: {key}"))?;
    if hits.next().is_some() {
        return Err(format!("Ambiguous: {key}"));
    }
    Ok(v.to_string())
}
pub fn target(part: &str, slotted: &str, slot: &str) -> Result<String, String> {
    if !matches!(part, "boot" | "init_boot" | "vendor_boot" | "recovery") {
        return Err("Unsupported partition".into());
    }
    match (slotted, slot) {
        ("yes", "a" | "b") => Ok(format!("{part}_{slot}")),
        ("no", "") => Ok(part.into()),
        _ => Err("Unknown partition layout".into()),
    }
}
pub fn size(raw: &str) -> Result<u64, String> {
    let n = raw
        .strip_prefix("0x")
        .or_else(|| raw.strip_prefix("0X"))
        .ok_or("Expected hex partition size")?;
    u64::from_str_radix(n, 16).map_err(|_| "Bad partition size".into())
}
pub fn filename(name: &str, part: &str, target: &str) -> Result<(), String> {
    for known in [
        "init_boot",
        "vendor_boot",
        "recovery",
        "boot",
        "vbmeta",
        "super",
        "system",
        "userdata",
        "dtbo",
    ] {
        if (name == known
            || name.starts_with(&format!("{known}_"))
            || name.starts_with(&format!("{known}-")))
            && known != part
        {
            return Err("Image name conflicts with partition".into());
        }
    }
    for slot in ["a", "b"] {
        let explicit = format!("{part}_{slot}");
        if (name == explicit
            || name.starts_with(&format!("{explicit}_"))
            || name.starts_with(&format!("{explicit}-")))
            && target != explicit
        {
            return Err("Image name conflicts with current slot".into());
        }
    }
    Ok(())
}
pub fn header(part: &str, h: &[u8], length: u64, capacity: u64) -> Result<(), String> {
    if h.len() < 64 || length < 4096 || length > capacity || length > 536870912 {
        return Err("Invalid image size or image exceeds partition".into());
    }
    let word = |i: usize| u32::from_le_bytes(h[i..i + 4].try_into().unwrap()) as u64;
    if part == "vendor_boot" {
        if &h[..8] != b"VNDRBOOT"
            || !matches!(word(8), 3 | 4)
            || !word(12).is_power_of_two()
            || word(12) < 2048
            || word(12) + word(24) > length
        {
            return Err("Expected vendor_boot v3/v4".into());
        }
    } else {
        if &h[..8] != b"ANDROID!" {
            return Err("Expected Android boot image".into());
        }
        let version = word(40);
        let kernel = word(8);
        let ramdisk = if version >= 3 { word(12) } else { word(16) };
        let page = if version >= 3 { 4096 } else { word(36) };
        if version > 4
            || !page.is_power_of_two()
            || page < 2048
            || page + kernel.div_ceil(page) * page + ramdisk > length
        {
            return Err("Malformed or truncated boot image".into());
        }
        match part {
            "init_boot" if version == 4 && kernel == 0 && ramdisk > 0 => (),
            "boot" if kernel > 0 => (),
            "recovery" if ramdisk > 0 => (),
            _ => return Err("Header does not match target".into()),
        }
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names() {
        assert!(filename("boot_b", "boot", "boot_b").is_ok());
        assert!(filename("boot_a", "boot", "boot_b").is_err());
        assert!(filename("recovery", "boot", "boot_b").is_err());
        assert!(filename("vendor_boot_a", "vendor_boot", "vendor_boot_a").is_ok());
    }
    #[test]
    fn vendor() {
        let mut h = [0u8; 64];
        h[..8].copy_from_slice(b"VNDRBOOT");
        h[8] = 4;
        h[13] = 16;
        h[25] = 16;
        assert!(header("vendor_boot", &h, 8192, 8192).is_ok());
        assert!(header("vendor_boot", &h, 4096, 8192).is_err());
        assert!(header("boot", &h, 8192, 8192).is_err());
    }
    #[test]
    fn vars() {
        assert_eq!(
            value(
                "(bootloader) partition-size:boot_a: 0x4000000\nFinished.",
                "partition-size:boot_a"
            )
            .unwrap(),
            "0x4000000"
        );
        assert!(value("unlocked: yes\nunlocked: no", "unlocked").is_err());
        assert!(value("is-unlocked: yes", "unlocked").is_err())
    }
    #[test]
    fn slots() {
        assert_eq!(target("boot", "yes", "b").unwrap(), "boot_b");
        assert_eq!(target("recovery", "no", "").unwrap(), "recovery");
        assert!(target("boot", "yes", "").is_err());
        assert!(target("userdata", "no", "").is_err());
        assert!(target("boot", "yes", "c").is_err())
    }
    #[test]
    fn sizes() {
        assert_eq!(size("0x4000000").unwrap(), 67108864);
        assert!(size("??").is_err())
    }
    #[test]
    fn images() {
        let mut h = [0u8; 64];
        h[..8].copy_from_slice(b"ANDROID!");
        h[40] = 4;
        h[9] = 16;
        assert!(header("boot", &h, 8192, 8192).is_ok());
        assert!(header("boot", &h, 8192, 4096).is_err());
        assert!(header("boot", &h, 4096, 8192).is_err());
        assert!(header("vendor_boot", &h, 8192, 8192).is_err());
        assert!(header("init_boot", &h, 8192, 8192).is_err());
        h[9] = 0;
        h[13] = 16;
        assert!(header("init_boot", &h, 8192, 8192).is_ok());
        assert!(header("boot", &h, 8192, 8192).is_err())
    }
}

pub fn ota(meta: &str, device: &str) -> Result<String, String> {
    let mut fields = std::collections::HashMap::new();
    for line in meta.lines() {
        if let Some((k, v)) = line.split_once('=') {
            if fields.insert(k.trim(), v.trim()).is_some() {
                return Err("Duplicate OTA metadata".into());
            }
        }
    }
    if device.is_empty()
        || !fields
            .get("pre-device")
            .is_some_and(|list| list.split('|').any(|x| x == device))
    {
        return Err("OTA device mismatch".into());
    }
    if !matches!(fields.get("ota-type").copied(), Some("AB" | "BLOCK"))
        || [
            "pre-build",
            "pre-build-incremental",
            "ota-downgrade",
            "ota-wipe",
            "spl-downgrade",
        ]
        .iter()
        .any(|k| fields.contains_key(k))
    {
        return Err("Full OTA only. Incremental, wipe or downgrade packages rejected.".into());
    }
    fields
        .get("post-build")
        .filter(|s| !s.is_empty())
        .map(|v| v.to_string())
        .ok_or("Missing OTA build".into())
}
#[test]
fn ota_guard() {
    let ok = "pre-device=sky|alpha\nota-type=AB\npost-build=vendor/sky/test";
    assert!(ota(ok, "sky").is_ok());
    for bad in [
        "pre-build=1",
        "pre-device=sky",
        "ota-wipe=yes",
        "ota-downgrade=yes",
        "pre-build-incremental=1",
    ] {
        assert!(ota(&format!("{ok}\n{bad}"), "sky").is_err())
    }
    assert!(ota(ok, "sk").is_err());
    assert!(ota(ok, "").is_err())
}
