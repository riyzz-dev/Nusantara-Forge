//! Arrange only scrcpy windows owned by a live Forge session.
use std::sync::Mutex;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, RECT},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    UI::WindowsAndMessaging::{
        EnumWindows, GetClientRect, GetWindowRect, GetWindowThreadProcessId, IsIconic,
        GetWindowLongW, IsWindowVisible, IsZoomed, SetWindowPos, ShowWindowAsync,
        GWL_EXSTYLE, HWND_NOTOPMOST, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SW_RESTORE, SW_MINIMIZE, WS_EX_TOPMOST,
    },
};

struct Session {
    pid: u32,
    serial: String,
    label: String,
}
static SESSIONS: Mutex<Vec<Session>> = Mutex::new(Vec::new());

pub struct Registration(u32);
impl Drop for Registration {
    fn drop(&mut self) {
        if let Ok(mut sessions) = SESSIONS.lock() {
            sessions.retain(|s| s.pid != self.0);
        }
    }
}
pub fn register(pid: u32, serial: &str, args: &[String]) -> Option<Registration> {
    let label = args.iter().find_map(|a| a.strip_prefix("--window-title=Forge · "))?;
    if serial.is_empty() || label.is_empty() {
        return None;
    }
    SESSIONS.lock().ok()?.push(Session {
        pid,
        serial: serial.to_owned(),
        label: label.to_owned(),
    });
    Some(Registration(pid))
}

struct Search {
    pid: u32,
    hwnd: HWND,
}
unsafe extern "system" fn visit(hwnd: HWND, param: LPARAM) -> i32 {
    // EnumWindows invokes this callback synchronously while Search is in scope.
    let search = unsafe { &mut *(param as *mut Search) };
    let mut pid = 0;
    unsafe {
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == search.pid && IsWindowVisible(hwnd) != 0 {
            search.hwnd = hwnd;
            return 0;
        }
    }
    1
}

fn bounds(work: RECT, frame: (i32, i32), video: (i32, i32), action: &str)
    -> Option<(i32, i32, i32, i32)> {
    let (w, h) = (work.right - work.left, work.bottom - work.top);
    let (vw, vh) = video;
    let (fw, fh) = frame;
    let (width, height) = match action {
        "mini" => (0.40, 0.55),
        "left" | "right" => (0.48, 0.86),
        "center" => (0.72, 0.75),
        _ => return None,
    };
    let (max_w, max_h) = ((w as f64 * width) as i32 - fw, (h as f64 * height) as i32 - fh);
    if vw <= 0 || vh <= 0 || max_w <= 0 || max_h <= 0 || fw < 0 || fh < 0 {
        return None;
    }
    let scale = (max_w as f64 / vw as f64).min(max_h as f64 / vh as f64);
    let cw = (vw as f64 * scale).round() as i32 + fw;
    let ch = (vh as f64 * scale).round() as i32 + fh;
    let x = match action {
        "left" => work.left + 8,
        "right" | "mini" => work.right - cw - 8,
        _ => work.left + (w - cw) / 2,
    };
    Some((x, work.top + (h - ch) / 2, cw, ch))
}

#[tauri::command]
pub fn desktop_window(serial: String, label: String, action: String) -> Result<(), String> {
    let sessions = SESSIONS.lock().map_err(|_| "Session unavailable")?;
    let pid = sessions.iter().find(|s| s.serial == serial && s.label == label)
        .ok_or("Session ended")?.pid;
    let mut search = Search { pid, hwnd: std::ptr::null_mut() };
    // Use the child process ID, never a window handle or PID supplied by the WebView.
    unsafe {
        EnumWindows(Some(visit), (&mut search as *mut Search) as LPARAM);
        let hwnd = search.hwnd;
        let mut owner = 0;
        if hwnd.is_null() || GetWindowThreadProcessId(hwnd, &mut owner) == 0 || owner != pid {
            return Err("Window not ready".into());
        }
        let flags = SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE;
        match action.as_str() {
            "minimize" | "restore" => {
                let cmd = if action == "restore" { SW_RESTORE } else { SW_MINIMIZE };
                if ShowWindowAsync(hwnd, cmd) == 0 {
                    return Err("Window state unavailable".into());
                }
            }
            "pin" => {
                let pinned = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST != 0;
                let order = if pinned { HWND_NOTOPMOST } else { HWND_TOPMOST };
                if SetWindowPos(hwnd, order, 0, 0, 0, 0, flags | SWP_NOSIZE | SWP_NOMOVE) == 0 {
                    return Err("Pin unavailable".into());
                }
            }
            _ => {
                if IsIconic(hwnd) != 0 || IsZoomed(hwnd) != 0 {
                    return Err("Restore window first".into());
                }
                let mut monitor: MONITORINFO = std::mem::zeroed();
                monitor.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
                let mut client: RECT = std::mem::zeroed();
                let mut outer: RECT = std::mem::zeroed();
                if GetMonitorInfoW(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST), &mut monitor) == 0
                    || GetClientRect(hwnd, &mut client) == 0 || GetWindowRect(hwnd, &mut outer) == 0 {
                    return Err("Window dimensions unavailable".into());
                }
                let frame = (outer.right - outer.left - client.right, outer.bottom - outer.top - client.bottom);
                let (x, y, w, h) = bounds(monitor.rcWork, frame, (client.right,client.bottom), &action)
                    .ok_or("Invalid window size")?;
                if SetWindowPos(hwnd, std::ptr::null_mut(), x, y, w, h, flags | SWP_NOZORDER) == 0 {
                    return Err("Could not place window".into());
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn window_stays_inside_work_area() {
        for (x, y, w, h) in [(0,0,800,500),(-1366,0,1366,728),(0,-1440,2560,1400)] {
            let work = RECT {left:x,top:y,right:x+w,bottom:y+h};
            for (vw,vh) in [(720,1280),(1920,1080),(1080,2460)] {
                for action in ["mini","left","right","center"] {
                    let (l,t,width,height) = bounds(work,(16,39),(vw,vh),action).unwrap();
                    assert!(l>=x && t>=y && l+width<=x+w && t+height<=y+h);
                    assert!(((width-16)*vh-(height-39)*vw).abs() <= vw.max(vh));
                    if action=="left" {assert!(l+width<=x+w/2);}
                    if action=="right" {assert!(l>=x+w/2);}
                }
            }
        }
    }
    #[test]
    fn window_controls_require_live_session() {
        assert!(desktop_window("missing".into(),"Mirror".into(),"pin".into()).is_err());
        assert!(register(1,"",&["--help".into()]).is_none());
    }
}
