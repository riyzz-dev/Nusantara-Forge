"""Build the temporary Forge display helper with JDK 17+ and the Android SDK."""
import os, subprocess, tempfile, zipfile
from pathlib import Path

root=Path(__file__).resolve().parent
sdk=Path(os.environ.get("ANDROID_HOME") or os.environ["ANDROID_SDK_ROOT"])
platforms=[p for p in (sdk/"platforms").glob("android-*/android.jar") if p.parent.name[8:].isdigit() and int(p.parent.name[8:])>=30]
platform=max(platforms,key=lambda p:int(p.parent.name[8:]))
tools=[p for p in (sdk/"build-tools").glob("*/lib/d8.jar") if all(x.isdigit() for x in p.parents[1].name.split("."))]
d8=max(tools,key=lambda p:tuple(map(int,p.parents[1].name.split("."))))
with tempfile.TemporaryDirectory() as out:
    subprocess.run(["javac","-encoding","UTF-8","--release","8","-classpath",platform,"-d",out,root/"ForgeDisplay.java"],check=True)
    subprocess.run(["java","-cp",d8,"com.android.tools.r8.D8","--lib",platform,"--min-api","30","--output",out,*Path(out).rglob("*.class")],check=True)
    with zipfile.ZipFile(root/"forge.jar","w") as jar:
        jar.write(Path(out)/"classes.dex","classes.dex")
print("Forge Display ready")
