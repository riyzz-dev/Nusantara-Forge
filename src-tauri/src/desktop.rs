//! Arrange only scrcpy windows owned by a live Forge session.
use std::sync::Mutex;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, RECT},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromRect, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    UI::WindowsAndMessaging::{
        EnumWindows, GetClientRect, GetWindowRect, GetWindowThreadProcessId, IsIconic,
        SetForegroundWindow, GetWindowLongW, IsWindowVisible, IsZoomed, SetWindowPos, ShowWindowAsync,
        GWL_EXSTYLE, HWND_NOTOPMOST, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SW_RESTORE, SW_MINIMIZE, WS_EX_TOPMOST,
    },
};

struct Session {
    pid: u32,
    serial: String,
    label: String,
    parked: bool,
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
        parked: false,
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
        "tile" => (1.0, 1.0),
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
    place(serial, label, &action, None)
}

// Split the Forge client area, leaving the taskbar and the desktop toolbar clear.
// All coordinates are physical pixels, including on secondary monitors.
fn cell(area: RECT, scale: f64, index: u32, count: u32) -> Result<RECT, String> {
    if index >= count || count > 12 || !(0.5..=8.0).contains(&scale) {
        return Err("Invalid layout".into());
    }
    let cols = count.min(4) as i32;
    let rows = count.div_ceil(4) as i32;
    let gap = (6.0 * scale).ceil() as i32;
    let top = area.top + (56.0 * scale).ceil() as i32;
    let w = (area.right - area.left) / cols;
    let h = (area.bottom - top - (76.0 * scale).ceil() as i32) / rows;
    if w < 140 || h < 160 { return Err("Enlarge desktop".into()); }
    let x = area.left + (index as i32 % cols) * w;
    let y = top + (index as i32 / cols) * h;
    Ok(RECT {left: x + gap, top: y + gap, right: x + w - gap, bottom: y + h - gap})
}

fn visible_area(area: RECT, work: RECT) -> Result<RECT, String> {
    let view = RECT {
        left: area.left.max(work.left),
        top: area.top.max(work.top),
        right: area.right.min(work.right),
        bottom: area.bottom.min(work.bottom),
    };
    if view.left >= view.right || view.top >= view.bottom {
        return Err("Desktop outside work area".into());
    }
    Ok(view)
}

// Limit both axes. A wide video is usually constrained by the column width,
// so shrinking only the height made Mini and Large look identical.
fn scaled_slot(mut slot: RECT, size: u32) -> RECT {
    let inset = |span: i32| span * (100 - size as i32) / 200;
    let dx = inset(slot.right - slot.left);
    let dy = inset(slot.bottom - slot.top);
    slot.left += dx;
    slot.right -= dx;
    slot.top += dy;
    slot.bottom -= dy;
    slot
}

#[tauri::command]
pub fn desktop_tile(window: tauri::WebviewWindow, serial: String, label: String,
    index: u32, count: u32, size: u32) -> Result<(), String> {
    let pos = window.inner_position().map_err(|e| e.to_string())?;
    let dim = window.inner_size().map_err(|e| e.to_string())?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    if !matches!(size, 55 | 70 | 85 | 100) || window.is_minimized().unwrap_or(true) {
        return Err("Invalid desktop".into());
    }
    let area = RECT {left: pos.x, top: pos.y, right: pos.x + dim.width as i32,
        bottom: pos.y + dim.height as i32};
    // The Windows work area excludes the taskbar. Use the monitor hosting
    // Forge, even if the phone window was previously on another display.
    let work = unsafe {
        let mut monitor: MONITORINFO = std::mem::zeroed();
        monitor.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        let handle = MonitorFromRect(&area, MONITOR_DEFAULTTONEAREST);
        if GetMonitorInfoW(handle, &mut monitor) == 0 {
            return Err("Work area unavailable".into());
        }
        monitor.rcWork
    };
    let view = visible_area(area, work)?;
    let slot = scaled_slot(cell(view, scale, index, count)?, size);
    place(serial, label, "tile", Some(slot))
}

fn place(serial: String, label: String, action: &str, slot: Option<RECT>) -> Result<(), String> {
    let mut sessions = SESSIONS.lock().map_err(|_| "Session unavailable")?;
    let session = sessions.iter_mut().find(|s| s.serial == serial && s.label == label)
        .ok_or("Session ended")?;
    let pid = session.pid;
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
        match action {
            "focus" => {
                session.parked = false;
                if IsIconic(hwnd) != 0 { ShowWindowAsync(hwnd, SW_RESTORE); }
                SetForegroundWindow(hwnd);
            }
            "park" => {
                if !session.parked && IsIconic(hwnd) == 0 {
                    session.parked = ShowWindowAsync(hwnd, SW_MINIMIZE) != 0;
                }
            }
            "reveal" => {
                if session.parked {
                    session.parked = false;
                    ShowWindowAsync(hwnd, SW_RESTORE);
                }
            }
            "minimize" | "restore" => {
                session.parked = false;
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
                let (x, y, w, h) = bounds(slot.unwrap_or(monitor.rcWork), frame, (client.right,client.bottom), action)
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
    fn tiles_leave_room_for_the_dock() {
        for scale in [1.0, 1.25, 2.0] {
            let pane = RECT {left:-1600, top:0, right:0, bottom:1080};
            let mut last = pane.left;
            for index in 0..3 {
                let slot = cell(pane, scale, index, 3).unwrap();
                let (x,y,w,h) = bounds(slot, (16,39), (720,1280), "tile").unwrap();
                assert!(x >= last && x+w <= pane.right && y >= 56 && y+h <= pane.bottom-76);
                last = x+w;
            }
            assert!(cell(pane,scale,0,0).is_err());
            assert!(cell(pane,scale,3,3).is_err());
            assert!(cell(pane,scale,0,13).is_err());
        }
    }
    #[test]
    fn tiles_fit_the_visible_part_of_an_offset_desktop() {
        let work = RECT { left: -1366, top: 0, right: 0, bottom: 728 };
        let area = RECT { left: -1510, top: -120, right: -110, bottom: 875 };
        let view = visible_area(area, work).unwrap();
        assert_eq!((view.left,view.top,view.right,view.bottom),(-1366,0,-110,728));
        for i in 0..2 {
            let slot = cell(view, 1.25, i, 2).unwrap();
            let (x,y,w,h) = bounds(slot, (16,39), (720,1280), "tile").unwrap();
            assert!(x >= work.left && x+w <= area.right && y >= work.top && y+h <= work.bottom);
        }
        let outside = RECT { left: 50, top: 0, right: 500, bottom: 400 };
        assert!(visible_area(outside, work).is_err());
    }

    #[test]
    fn compact_sizes_work_for_wide_and_tall_apps() {
        let area = RECT { left: 0, top: 0, right: 1080, bottom: 680 };
        let slot = cell(area, 1.0, 0, 2).unwrap();
        for video in [(1280,720), (720,1280)] {
            let mut previous = (0,0);
            for size in [55,70,85,100] {
                let (x,y,w,h) = bounds(scaled_slot(slot,size), (16,39), video, "tile").unwrap();
                assert!(w > previous.0 && h > previous.1);
                assert!(x>=slot.left && y>=slot.top && x+w<=slot.right && y+h<=slot.bottom);
                previous = (w,h);
            }
        }
    }

    #[test]
    fn window_controls_require_live_session() {
        assert!(desktop_window("missing".into(),"Mirror".into(),"pin".into()).is_err());
        assert!(register(1,"",&["--help".into()]).is_none());
    }
}
