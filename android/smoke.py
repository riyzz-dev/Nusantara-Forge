"""Run only on the clean CI emulator. Exercise the real shell bridge, never a user's device."""
import json, os, subprocess, struct, time, select
from pathlib import Path
def adb(*args):
    return subprocess.check_output(["adb","-e",*args],timeout=30)
assert adb("shell","getprop","ro.kernel.qemu").strip()==b"1"
folder="/data/local/tmp/forge-smoke-"+str(os.getpid())
remote=folder+"/forge.jar"
cmd=["adb","-e","shell","-T","CLASSPATH="+remote,"app_process","/","id.riyzz.forge.ForgeDisplay"]
jar=Path(__file__).with_name("forge.jar")
adb("shell","mkdir","-m","700",folder)
try:
    adb("push",str(jar),remote)
    assert adb("shell","-T",f"chmod 400 {remote} && cat {remote}")==jar.read_bytes()
    print("PASS binary transfer and verification")
    catalog=subprocess.check_output([*cmd,"catalog"],timeout=40)
    apps=[json.loads(s) for s in catalog.splitlines() if s.startswith(b"{")]
    assert any(a["id"]=="com.android.settings" and a.get("icon") for a in apps),len(apps)
    print("PASS real app labels and icons",len(apps),flush=True)
    p=subprocess.Popen([*cmd,"com.android.settings","720","1280","240"],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    try:
        header=p.stdout.read(8)
        assert header[:4]==b"NFD1" and len(header)==8,repr(header)
        display=struct.unpack(">I",header[4:])[0]
        assert display>0
        def frame(pipe=p.stdout):
            size,=struct.unpack(">I",pipe.read(4))
            assert 0<size<4000000
            data=pipe.read(size)
            assert data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9")
            return data
        data=frame()
        for _ in range(30):
            if len(data)>17000: break
            data=frame()
        print("Display",display,"frame",len(data),flush=True)
        assert len(data)>17000
        # Exercise two real simultaneous app surfaces on the CI emulator.
        ids={a["id"] for a in apps}
        candidates=["com.android.deskclock","com.google.android.deskclock","com.android.contacts",
                    "com.google.android.contacts","com.android.calendar","com.android.calculator2",
                    "com.android.dialer","com.android.camera2","com.android.documentsui"]
        second=next((i for i in candidates if i in ids),None)
        assert second, sorted(ids)
        q=subprocess.Popen([*cmd,second,"720","1280","240"],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
        try:
            header=q.stdout.read(8)
            assert header[:4]==b"NFD1" and len(header)==8,repr(header)
            next_display=struct.unpack(">I",header[4:])[0]
            assert next_display>0 and next_display!=display
            for _ in range(40):
                other=frame(q.stdout)
                if len(other)>8500: break
            assert len(other)>8500 and other!=data
            assert p.poll() is None and q.poll() is None
            print("PASS two active displays",display,next_display,second,len(other),flush=True)
            q.stdin.write(b"stop\n")
            q.stdin.flush()
            q.communicate(timeout=10)
            assert q.returncode==0
        finally:
            if q.poll() is None: q.kill()
        # Allow activity startup transitions to settle before applying the swipe.
        for _ in range(60):
            if not select.select([p.stdout],[],[],0.45)[0]: break
            data=frame()
        p.stdin.write(b"swipe 360 1050 360 310 280\nping\n")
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
    adb("shell","rmdir",folder)
