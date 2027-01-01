package id.riyzz.forge;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.os.Build;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import org.json.JSONObject;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** A foreground, single-purpose ADB shell process. No service, APK, network or primary display capture. */
public final class ForgeDisplay {
    private static final DataOutputStream OUT = new DataOutputStream(
        new BufferedOutputStream(new FileOutputStream(FileDescriptor.out)));
    private static volatile boolean active = true, paused = false;
    private static volatile long heartbeat = SystemClock.elapsedRealtime();
    // app_process does not always run the normal Application startup sequence.
    // Initialize only this helper's process-local region, before ActivityThread.
    private static void bootstrapMemory() throws ReflectiveOperationException {
        if (Build.VERSION.SDK_INT < 37) return;
        Class<?> memory;
        try {
            memory = Class.forName("com.android.internal.os.ApplicationSharedMemory");
        } catch (ClassNotFoundException absent) {
            return;
        }
        try {
            memory.getMethod("getInstance").invoke(null);
        } catch (java.lang.reflect.InvocationTargetException failure) {
            if (!(failure.getCause() instanceof IllegalStateException)) throw failure;
            Object region = memory.getMethod("create").invoke(null);
            memory.getMethod("setInstance", memory).invoke(null, region);
        }
    }

    private static final PrintStream ERR = new PrintStream(new FileOutputStream(FileDescriptor.err), true);
    private static void stage(String phase) {
        ERR.println("FD/" + phase + " API " + Build.VERSION.SDK_INT);
    }
    private static void report(Throwable t) {
        Throwable reason = t;
        for (int i=0; i<8 && reason.getCause()!=null; i++) reason=reason.getCause();
        ERR.println("FD/error " + reason);
        t.printStackTrace(ERR);
    }
    private static Context context() throws Exception {
        // app_process has no Activity. Obtain the Android system context for
        // the existing shell UID, then request services as com.android.shell.
        Class<?> at = Class.forName("android.app.ActivityThread");
        Object thread = at.getMethod("systemMain").invoke(null);
        Context system = (Context) at.getMethod("getSystemContext").invoke(thread);
        return system.createPackageContext("com.android.shell", 0);
    }
    public static void main(String[] args) {
        try {
            stage("boot");
            bootstrapMemory();
            stage("context");
            start(args);
        } catch (Throwable t) {
            report(t);
            System.exit(1);
        }
    }
    private static void start(String[] args) throws Exception {
        if (Looper.getMainLooper() == null) Looper.prepareMainLooper();
        final Context ctx = context();
        Thread task = new Thread(() -> {
            int code = 0;
            try {
                if (args.length == 1 && "catalog".equals(args[0])) catalog(ctx.getPackageManager());
                else if (args.length == 4) stream(ctx, args);
                else throw new IllegalArgumentException("Invalid request");
            } catch (Throwable e) {
                report(e);
                code = 1;
            } finally {
                System.exit(code);
            }
        }, "ForgeDisplay");
        task.start();
        Looper.loop();
    }
    private static void catalog(PackageManager pm) throws Exception {
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        Set<String> seen = new HashSet<>();
        Bitmap tile = Bitmap.createBitmap(72,72,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(tile);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int total = 0;
        for (ResolveInfo info : pm.queryIntentActivities(main, 0)) {
            if (info.activityInfo == null) continue;
            String id = info.activityInfo.packageName;
            if (!seen.add(id)) continue;
            JSONObject row = new JSONObject().put("id", id);
            try {
                row.put("label", info.loadLabel(pm).toString());
                if (total < 7200000) {
                    Drawable icon = info.loadIcon(pm);
                    tile.eraseColor(0);
                    icon.setBounds(0,0,72,72);
                    icon.draw(canvas);
                    bytes.reset();
                    tile.compress(Bitmap.CompressFormat.PNG,100,bytes);
                    row.put("icon", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP));
                }
            } catch (RuntimeException ignored) { /* use local glyph for this item */ }
            byte[] json = row.toString().getBytes("UTF-8");
            if (json.length > 40000) continue;
            OUT.write(json);
            OUT.writeByte('\n');
            total += json.length+1;
            if (total >= 7900000) break;
        }
        OUT.flush();
    }
    private static String run(String... args) throws Exception {
        Process p = new ProcessBuilder(args).redirectErrorStream(true).start();
        p.getOutputStream().close();
        if (!p.waitFor(8,TimeUnit.SECONDS)) {
            p.destroyForcibly();
            throw new IOException("Android command timeout");
        }
        byte[] b = new byte[4096];
        int n=p.getInputStream().read(b);
        String text=n>0?new String(b,0,n,"UTF-8"):"";
        if (p.exitValue()!=0 || text.contains("Error:") || text.contains("Exception"))
            throw new IOException(text);
        return text;
    }
    private static void controls(int display, int width, int height) {
        if (display <= 0) return;
        String d = Integer.toString(display);
        try (BufferedReader input = new BufferedReader(new InputStreamReader(new FileInputStream(FileDescriptor.in),"UTF-8"))) {
            String line;
            while (active && (line=input.readLine())!=null) {
                heartbeat=SystemClock.elapsedRealtime();
                if ("stop".equals(line)) break;
                if ("pause".equals(line)) { paused=true; continue; }
                if ("resume".equals(line)) { paused=false; continue; }
                if ("ping".equals(line)||paused||line.length()>160) continue;
                String[] a=line.split(" ");
                try {
                    if (a.length==2 && a[0].equals("key") && a[1].matches("4|19|20|21|22|61|62|66|67|112")) {
                        run("/system/bin/input","-d",d,"keyevent",a[1]);
                    } else if (a.length==2 && a[0].equals("text") && a[1].matches("[A-Za-z0-9@_.,+\\-]{1,96}")) {
                        run("/system/bin/input","-d",d,"text",a[1]);
                    } else if ((a.length==3&&a[0].equals("tap"))||(a.length==6&&a[0].equals("swipe"))) {
                        for (int i=1;i<a.length;i++) {
                            int v=Integer.parseInt(a[i]);
                            if (v<0||v>=(i==5?2001:i%2==1?width:height)) throw new IllegalArgumentException();
                        }
                        if (a.length==3) run("/system/bin/input","-d",d,"tap",a[1],a[2]);
                        else run("/system/bin/input","-d",d,"swipe",a[1],a[2],a[3],a[4],a[5]);
                    }
                } catch (IllegalArgumentException ignored) { }
            }
        } catch (Exception e) {
            report(e);
        } finally { active=false; }
    }
    private static void stream(Context ctx, String[] args) throws Exception {
        if (Build.VERSION.SDK_INT<30) throw new IOException("Android 11+ required");
        String pkg=args[0];
        int w=Integer.parseInt(args[1]),h=Integer.parseInt(args[2]),dpi=Integer.parseInt(args[3]);
        if (!pkg.matches("[a-zA-Z0-9_]+(\\.[a-zA-Z0-9_]+)+")||
                w<320||h<320||w>1920||h>1920||dpi<120||dpi>480) throw new IOException("Invalid screen");
        stage("launcher");
        Intent app=ctx.getPackageManager().getLaunchIntentForPackage(pkg);
        if (app==null || app.getComponent()==null || !pkg.equals(app.getComponent().getPackageName()))
            throw new IOException("Launcher unavailable");
        stage("display");
        DisplayManager dm=ctx.getSystemService(DisplayManager.class);
        ImageReader reader=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
        VirtualDisplay screen=null;
        try {
            screen=dm.createVirtualDisplay("Nusantara Forge",w,h,dpi,reader.getSurface(),
                DisplayManager.VIRTUAL_DISPLAY_FLAG_PUBLIC |
                DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY |
                DisplayManager.VIRTUAL_DISPLAY_FLAG_PRESENTATION);
            if (screen==null) throw new IOException("Virtual display unavailable");
            final int id=screen.getDisplay().getDisplayId();
            if (id<=0) throw new IOException("Invalid virtual display");
            stage("launch");
            run("/system/bin/am","start","--user","current","--display",Integer.toString(id),
                "-a",Intent.ACTION_MAIN,"-c",Intent.CATEGORY_LAUNCHER,"-n",app.getComponent().flattenToString());
            stage("stream");
            OUT.writeInt(0x4e464431);
            OUT.writeInt(id);
            OUT.flush();
            heartbeat=SystemClock.elapsedRealtime();
            Thread input=new Thread(()->controls(id,w,h),"ForgeInput");
            input.setDaemon(true);
            input.start();
            Bitmap bitmap=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            ByteBuffer tight=ByteBuffer.allocateDirect(w*h*4);
            ByteArrayOutputStream bytes=new ByteArrayOutputStream(128000);
            while(active && SystemClock.elapsedRealtime()-heartbeat<30000) {
                long start=SystemClock.elapsedRealtime();
                try (Image frame=reader.acquireLatestImage()) {
                    if (frame!=null&&!paused) {
                        Image.Plane plane=frame.getPlanes()[0];
                        if (plane.getPixelStride()!=4) throw new IOException("Unsupported pixel format");
                        ByteBuffer pixels=plane.getBuffer();
                        if (plane.getRowStride()==w*4) bitmap.copyPixelsFromBuffer(pixels);
                        else {
                            tight.clear();
                            for(int y=0;y<h;y++){
                                int pos=y*plane.getRowStride();
                                pixels.limit(pos+w*4);
                                pixels.position(pos);
                                tight.put(pixels);
                            }
                            tight.flip();
                            bitmap.copyPixelsFromBuffer(tight);
                        }
                        bytes.reset();
                        if (bitmap.compress(Bitmap.CompressFormat.JPEG,78,bytes)) {
                            OUT.writeInt(bytes.size());
                            bytes.writeTo(OUT);
                            OUT.flush();
                        }
                    }
                }
                SystemClock.sleep(Math.max(5,(paused?250:66)-(SystemClock.elapsedRealtime()-start)));
            }
        } finally {
            active=false;
            if (screen!=null) screen.release();
            reader.close();
        }
    }
}
