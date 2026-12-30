// Snapshot present USB interfaces without opening a port or loading a driver.
// A transient USB identity is an observation, never proof of the handset or ROM.
use super::*;
use windows_sys::Win32::Devices::DeviceAndDriverInstallation::*;

fn usb_mode(id: &str) -> Option<&'static str> {
    let upper = id.to_ascii_uppercase();
    let mut path = upper.split('\\');
    if path.next()? != "USB" {
        return None;
    }
    let mut parts = path.next()?.split('&');
    match (parts.next()?, parts.next()?) {
        ("VID_0E8D", "PID_0003") => Some("MediaTek BROM"),
        ("VID_0E8D", "PID_2000") => Some("MediaTek Preloader"),
        ("VID_05C6", "PID_9008") => Some("Qualcomm EDL 9008"),
        _ => None,
    }
}

fn inventory() -> Result<Value, String> {
    let filter = windows_sys::core::w!("USB");
    let flags = CM_GETIDLIST_FILTER_ENUMERATOR | CM_GETIDLIST_FILTER_PRESENT;
    for _ in 0..3 {
        let mut size = 0;
        // The API reports a count of UTF-16 units including both terminators.
        let result = unsafe { CM_Get_Device_ID_List_SizeW(&mut size, filter, flags) };
        if result != CR_SUCCESS || !(1..=1_048_576).contains(&size) {
            return Err(format!("Windows USB inventory ({result})"));
        }
        let mut data = vec![0u16; size as usize];
        let status = unsafe { CM_Get_Device_ID_ListW(filter, data.as_mut_ptr(), size, flags) };
        if status == CR_BUFFER_SMALL {
            continue; // A device appeared between the size query and the read.
        }
        if status != CR_SUCCESS {
            return Err(format!("Windows USB list ({status})"));
        }
        let mut rows = Vec::new();
        for item in data.split_inclusive(|c| *c == 0) {
            if item.len() <= 1 || item.last() != Some(&0) {
                break;
            }
            let id = String::from_utf16_lossy(&item[..item.len() - 1]);
            let mode = usb_mode(&id);
            let mut node = 0;
            let mut state = 0;
            let mut problem = 0;
            // Each item points to a NUL-terminated string in the live buffer.
            let code = unsafe {
                if CM_Locate_DevNodeW(&mut node, item.as_ptr(), 0) == CR_SUCCESS
                    && CM_Get_DevNode_Status(&mut state, &mut problem, node, 0) == CR_SUCCESS
                {
                    Some(if state & DN_HAS_PROBLEM != 0 {
                        problem
                    } else {
                        0
                    })
                } else {
                    None
                } // vanished before the status check
            };
            if mode.is_some() || code.is_some_and(|c| c != 0) {
                rows.push(json!({"id":id,"mode":mode,"code":code}));
            }
        }
        return Ok(Value::Array(rows));
    }
    Err("USB list changed during scan".into())
}

#[tauri::command]
pub async fn rescue_usb() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(inventory)
        .await
        .map_err(err)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_usb_pairs_only() {
        assert_eq!(
            usb_mode(r"USB\VID_0E8D&PID_0003\demo"),
            Some("MediaTek BROM")
        );
        assert_eq!(
            usb_mode(r"usb\vid_0e8d&pid_2000&mi_01\demo"),
            Some("MediaTek Preloader")
        );
        assert_eq!(
            usb_mode(r"USB\VID_05C6&PID_9008\demo"),
            Some("Qualcomm EDL 9008")
        );
        for id in [
            r"USB\VID_05C6&PID_90080",
            r"USB\VID_0E8D&PID_9008",
            r"USB\VID_05C6&PID_900E",
            r"USB\VID_0000&PID_1234\VID_05C6&PID_9008",
            r"PCI\VID_0E8D&PID_0003",
        ] {
            assert_eq!(usb_mode(id), None);
        }
    }
    #[test]
    fn read_windows_usb_inventory() {
        assert!(inventory().unwrap().is_array());
    }
}
