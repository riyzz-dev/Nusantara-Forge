"""Run only on the clean CI emulator. Exercise the real shell bridge, never a user's device."""
import json, os, subprocess, struct, time
from pathlib import Path
def adb(*args):
    return subprocess.check_output(["adb","-e",*args],timeout=30)
assert adb("shell","getprop","ro.kernel.qemu").strip()==b"1"
remote="/data/local/tmp/forge-smoke.jar"
cmd=["adb","-e","shell","-T","CLASSPATH="+remote,"app_process","/","id.riyzz.forge.ForgeDisplay"]
subprocess.run(["adb","-e","shell","-T","umask 077; set -C; cat > "+remote+" && chmod 400 "+remote],input=Path(__file__).with_name("forge.jar").read_bytes(),timeout=20,check=True)
try:
    adb("shell","chmod","400",remote)
    catalog=subprocess.check_output([*cmd,"catalog"],timeout=40)
    apps=[json.loads(s) for s in catalog.splitlines() if s.startswith(b"{")]
    assert any(a["id"]=="com.android.settings" and a.get("icon") for a in apps),len(apps)
    print("PASS real app labels and icons",len(apps),flush=True)
    p=subprocess.Popen([*cmd,"com.android.settings","540","960","200"],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    try:
        header=p.stdout.read(8)
        assert header[:4]==b"NFD1" and len(header)==8,repr(header)
        display=struct.unpack(">I",header[4:])[0]
        assert display>0
        def frame():
            size,=struct.unpack(">I",p.stdout.read(4))
            assert 0<size<4000000
            data=p.stdout.read(size)
            assert data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9")
            return data
        data=frame()
        for _ in range(30):
            if len(data)>17000: break
            data=frame()
        print("Display",display,"frame",len(data),flush=True)
        assert len(data)>17000
        p.stdin.write(b"swipe 260 780 260 240 280\nping\n")
        p.stdin.flush()
        for _ in range(30):
            if frame()!=data: break
        else: raise RuntimeError("No frame change")
        time.sleep(.7)
        p.stdin.write(b"stop\n")
        p.stdin.flush()
        p.communicate(timeout=10)
        assert p.returncode==0,p.returncode
        print("PASS second display, JPEG frames, input and teardown",flush=True)
    finally:
        if p.poll() is None: p.kill()
finally:
    adb("shell","rm","-f",remote)
