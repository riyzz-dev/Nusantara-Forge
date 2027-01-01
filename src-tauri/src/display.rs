//! Local Forge Display transport. Use the selected, already authorised ADB device.
//! Each helper owns exactly one non-primary display and exits on pipe closure.
use std::{
    collections::HashMap, io::{Read, Write}, os::windows::process::CommandExt,
    path::{Path, PathBuf}, process::{Command, Stdio}, sync::{Arc, LazyLock, Mutex},
    sync::atomic::{AtomicU64, Ordering}, thread, time::{Duration, Instant},
};
use tauri::AppHandle;
use super::{err,tool};

static HELPER: &[u8]=include_bytes!("../../android/forge.jar");
static COUNTER: AtomicU64=AtomicU64::new(1);
struct Surface {
    frame: Vec<u8>,
    stop: bool,
    touched: Instant,
    controls: Vec<String>,
}
type Slot = Arc<Mutex<Surface>>;
static LIVE: LazyLock<Mutex<HashMap<String,Slot>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
fn adb(path:&Path,serial:&str)->Command {
    let mut cmd=Command::new(path);
    cmd.creation_flags(0x08000000).args(["-s",serial]).stdin(Stdio::null());
    cmd
}
fn timed(mut command: Command, secs:u64) -> Result<Vec<u8>,String> {
    let mut child=command.stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(err)?;
    let pipe=child.stdout.take().unwrap();
    let out=thread::spawn(move||{
        let mut data=Vec::new();
        let _=pipe.take(8_100_000).read_to_end(&mut data);
        data
    });
    let errors=super::read(child.stderr.take().unwrap());
    let start=Instant::now();
    loop {
        if let Some(status)=child.try_wait().map_err(err)?{
            if status.success(){return out.join().map_err(|_|"Transport unavailable".into());}
            return Err(String::from_utf8_lossy(&errors.join().unwrap_or_default()).chars().take(480).collect());
        }
        if start.elapsed()>Duration::from_secs(secs){
            let _=child.kill();let _=child.wait();return Err("ADB timeout".into());
        }
        thread::sleep(Duration::from_millis(35));
    }
}
// Always use ADB's file transfer protocol for the binary, including on Windows.
// Do not load the JAR until Android returns the exact bytes embedded in this EXE.
struct Upload(PathBuf);
impl Drop for Upload {
    fn drop(&mut self) { let _ = std::fs::remove_file(&self.0); }
}
fn verify_helper(bytes:&[u8])->Result<(), String> {
    if bytes != HELPER { return Err("FD/transfer".into()); }
    Ok(())
}
struct Bridge {path:PathBuf,serial:String,dir:String,remote:String}
impl Bridge {
    fn new(app:&AppHandle,serial:String)->Result<Self,String>{
        if serial.is_empty() || serial.len()>256 || serial.chars().any(|c|c.is_control()||c.is_whitespace()){
            return Err("Invalid device".into());
        }
        let path=tool(app,"adb")?;
        let name=format!("forge-{}-{}-{}",std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(err)?.as_nanos(),
            COUNTER.fetch_add(1,Ordering::Relaxed));
        let local=std::env::temp_dir().join(format!("{name}.jar"));
        let mut file=std::fs::OpenOptions::new().write(true).create_new(true).open(&local).map_err(err)?;
        let upload=Upload(local);
        let write=file.write_all(HELPER);
        drop(file);
        write.map_err(err)?;

        // Only generated names appear in remote commands. Never reuse an existing directory.
        let dir=format!("/data/local/tmp/{name}");
        let remote=format!("{dir}/forge.jar");
        let mut mkdir=adb(&path,&serial);
        mkdir.args(["shell","mkdir","-m","700",&dir]);
        timed(mkdir,6)?;
        let this=Self{path,serial,dir,remote};
        let mut push=adb(&this.path,&this.serial);
        push.arg("push").arg(&upload.0).arg(&this.remote);
        timed(push,15)?;
        let mut verify=adb(&this.path,&this.serial);
        verify.args(["shell","-T",&format!("chmod 400 {0} && cat {0}",this.remote)]);
        verify_helper(&timed(verify,8)?)?;
        Ok(this)
    }
    fn start(&self)->Command{
        let mut cmd=adb(&self.path,&self.serial);
        cmd.args(["shell","-T",&format!("CLASSPATH={}",self.remote),"app_process","/","id.riyzz.forge.ForgeDisplay"]);
        cmd
    }
}
impl Drop for Bridge {
    fn drop(&mut self) {
        let mut remove=adb(&self.path,&self.serial);
        remove.args(["shell",&format!("rm -f {} && rmdir {}",self.remote,self.dir)]);
        let _=timed(remove,4);
    }
}

#[tauri::command]
pub async fn forge_catalog(app:AppHandle,serial:String)->Result<String,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let _active=super::update::ACTIVE.try_read().map_err(|_|"Updating")?;
        let bridge=Bridge::new(&app,serial)?;
        let mut cmd=bridge.start();
        cmd.arg("catalog");
        String::from_utf8(timed(cmd,40)?).map_err(err)
    }).await.map_err(err)?
}

fn valid_package(p:&str)->bool{
    p.len()<=255 && p.contains('.') && p.split('.').all(|part|!part.is_empty()&&
        part.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'))
}
fn valid_control(s:&str)->bool{
    if s.len()>112{return false;}
    let parts:Vec<_>=s.split(' ').collect();
    match parts.as_slice(){
        ["stop"|"pause"|"resume"]=>true,
        ["tap",_,_]|["swipe",_,_,_,_,_]=>parts[1..].iter().all(|p|p.parse::<u16>().is_ok_and(|v|v<=2000)),
        ["key","4"|"19"|"20"|"21"|"22"|"61"|"62"|"66"|"67"|"112"]=>true,
        ["text",v]=>!v.is_empty()&&v.len()<=96&&v.bytes().all(|b|b.is_ascii_alphanumeric()||b"@_.,+-".contains(&b)),
        _=>false
    }
}
fn packet(r:&mut impl Read)->Result<Vec<u8>,String>{
    let mut b=[0;4];
    r.read_exact(&mut b).map_err(err)?;
    let size=u32::from_be_bytes(b) as usize;
    if !(4..=4_000_000).contains(&size){return Err("Invalid frame length".into());}
    let mut data=vec![0;size]; r.read_exact(&mut data).map_err(err)?;
    if !data.starts_with(&[255,216]) || !data.ends_with(&[255,217]) { return Err("Invalid JPEG".into()); }
    Ok(data)
}
fn read_frames(mut pipe:impl Read,slot:Slot)->Result<(),String>{
    let mut b=[0;8];pipe.read_exact(&mut b).map_err(err)?;
    if &b[..4]!=b"NFD1" || b[4..]==[0u8;4] {return Err("Invalid display".into());}
    loop{
        let frame=packet(&mut pipe)?;
        let mut data=slot.lock().map_err(|_|"Closed")?;
        if data.stop {return Ok(());}
        // A slow WebView may skip frames. Never accumulate a video queue.
        data.frame=frame;
    }
}
fn watch(app:AppHandle,serial:String,package:String,w:u32,h:u32,dpi:u32,slot:Slot)->Result<(),String>{
    let _active=super::update::ACTIVE.try_read().map_err(|_|"Updating")?;
    let bridge=Bridge::new(&app,serial)?;
    if slot.lock().map_err(|_|"Closed")?.stop {return Ok(());}
    let mut child=bridge.start().args([package,w.to_string(),h.to_string(),dpi.to_string()])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(err)?;
    let mut input=child.stdin.take().unwrap();
    let reader=child.stdout.take().unwrap();
    let errors=super::read(child.stderr.take().unwrap());
    let sink=slot.clone();
    let read=thread::spawn(move||read_frames(reader,sink));
    let mut last=Instant::now();
    let mut closed=false;
    loop {
        let (stop, commands)={
            let mut state=slot.lock().map_err(|_|"Closed")?;
            (state.stop || state.touched.elapsed()>Duration::from_secs(22),std::mem::take(&mut state.controls))
        };
        if stop {closed=true;let _=input.write_all(b"stop\n");break;}
        if read.is_finished() || child.try_wait().map_err(err)?.is_some(){break;}
        if !commands.is_empty() || last.elapsed()>Duration::from_secs(4){
            let line=if commands.is_empty(){"ping".to_owned()}else{commands.join("\n")};
            if writeln!(input,"{}",line).is_err(){break;}
            last=Instant::now();
        }
        thread::sleep(Duration::from_millis(25));
    }
    drop(input);
    for _ in 0..40 {
        if child.try_wait().map_err(err)?.is_some(){break;}
        thread::sleep(Duration::from_millis(40));
    }
    let _=child.kill();let _=child.wait();
    let res=read.join().map_err(|_|"Frame reader")?;
    let reason=errors.join().unwrap_or_default();
    if closed{return Ok(());}
    let detail=String::from_utf8_lossy(&reason).chars().take(520).collect::<String>();
    Err(if detail.trim().is_empty(){res.err().unwrap_or_else(||"Display ended".into())}else{detail})
}

#[tauri::command]
pub async fn forge_start(app:AppHandle,serial:String,token:String,package:String,w:u32,h:u32,dpi:u32)->Result<(),String>{
    if !valid_package(&package)||token.len()>80||token.is_empty()||
        !matches!((w,h),(540,960)|(960,540)|(720,1280)|(1280,720)|(960,720))||
        !matches!(dpi,160|200|240|280|320|400) {return Err("Invalid display request".into());}
    let slot=Arc::new(Mutex::new(Surface{stop:false,frame:vec![],controls:vec![],touched:Instant::now()}));
    {
        let mut live=LIVE.lock().map_err(|_|"Busy")?;
        if live.len()>=6 || live.contains_key(&token){return Err("Close another window first".into());}
        live.insert(token.clone(),slot.clone());
    }
    let result=tauri::async_runtime::spawn_blocking(move||watch(app,serial,package,w,h,dpi,slot)).await;
    if let Ok(mut live)=LIVE.lock(){live.remove(&token);}
    result.map_err(err)?
}

#[tauri::command]
pub fn forge_poll(token:String,controls:Vec<String>)->Result<tauri::ipc::Response,String>{
    if controls.len()>24||!controls.iter().all(|s|valid_control(s)){return Err("Invalid controls".into());}
    let slot=LIVE.lock().map_err(|_|"Busy")?.get(&token).cloned().ok_or("Closed")?;
    let mut data=slot.lock().map_err(|_|"Closed")?;
    data.touched=Instant::now();
    for s in controls{
        if s=="stop"{data.stop=true;}
        else if data.controls.len()<32{data.controls.push(s);}
    }
    Ok(tauri::ipc::Response::new(std::mem::take(&mut data.frame)))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn helper_integrity() {
        assert!(verify_helper(HELPER).is_ok());
        assert!(verify_helper(&HELPER[..HELPER.len()-1]).is_err());
        let mut bad=HELPER.to_vec();
        bad[2]^=1;
        assert!(verify_helper(&bad).is_err());
    }
    #[test] fn limited_input(){
        assert!(valid_package("com.android.settings"));
        for p in ["abc", "x.y; id","a..b","--help","a.b /"]{assert!(!valid_package(p));}
        for line in ["key 4","swipe 3 2 1 9 290","tap 0 0","text xyz123","pause","resume"]{assert!(valid_control(line));}
        for line in ["key 26","key 4\nstop","text a b","text xyz;","tap 2 -1","tap 9000 0"]{assert!(!valid_control(line));}
    }
    #[test] fn frames_are_bounded(){
        assert!(packet(&mut &b"\0\0\0\x04\xff\xd8\xff\xd9"[..]).is_ok());
        for b in [&b"\xff\xff\xff\xff"[..],b"\0\0\0\x04aaaa",b"\0\0\0\x04\xff"]{
            assert!(packet(&mut &b[..]).is_err());
        }
    }
}
