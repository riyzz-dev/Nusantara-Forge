"""Run after npm run build. All IPC is simulated. No device, installer or web service is used."""
import http.server
import os
import threading
from playwright.sync_api import sync_playwright

os.chdir('dist')
server = http.server.HTTPServer(('127.0.0.1', 0), http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={'width':800,'height':540})
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.add_init_script(r"""
    localStorage.seen='1';window.isTauri=true;
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}};
    window.calls=[]; window.seconds=205; window.ports=[];
    window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(c,x)=>{
      calls.push([c,x]);
      if(c==='locate')return 'C:/tools/'+x.name+'.exe';
      if(c==='rescue_usb')return ports;
      if(c==='partitions')return {'is-userspace':'yes',product:'test','current-slot':'b','slot-unbootable:b':'yes','slot-retry-count:b':'0'};
      if(c==='ai_assets')return {engine:false,model:false};
      if(c==='driver_action')return [{id:"UNRELATED",code:0,name:"Other USB"},...ports.map(x=>({...x,name:'MediaTek'}))];
      if(c==='plugin:dialog|open')return "D:/official.zip";
      if(c==='firmware')return {path:x.path,sha:"a".repeat(64),size:2000,entries:["payload.bin"],kind:"Android OTA",devices:["sky"],meta:"post-build=example",fullOta:true};
      if(c==='execute'){
        const args=x.args.join(" ");
        if(args==='devices')return "FB123 fastboot";
        if(args==='devices -l')return "PHONE device model:Infinix_X6882\nLOCK unauthorized\nOTA sideload\nREC recovery";
        if(args==='shell getprop')return "[ro.product.device]: [X6882]\n[ro.product.model]: [Infinix X6882]\n[ro.board.platform]: [mt6789]\n[sys.boot_completed]: [0]\n[ro.boot.slot_suffix]: [_a]\n[ro.serialno]: [PRIVATE-ONE]";
        if(args==='shell cat /proc/uptime')return seconds+' 12.00';
        if(x.args[0]==='logcat')return "system_server died PRIVATE-TWO  user@example.net";
        if(args==='shell dumpsys battery')return 'level: 60';
      }
      return '';
    }};
    """)
    page.goto("http://127.0.0.1:"+str(server.server_port))
    center=page.locator(".rescue")
    def click(label):
        center.get_by_role("button",name=label,exact=True).first.click()
    def fits():
        assert page.locator("article").evaluate("e=>e.scrollWidth<=e.clientWidth")
    def shot(name):
        if os.environ.get("PREVIEW"):
            page.screenshot(path="/tmp/rescue-"+name+".png")
    page.locator('aside button[title="Rescue Center"]').click()
    page.locator("header select").select_option("adbPHONE")
    center.get_by_text("mt6789",exact=True).wait_for()
    fits()
    shot("boot")
    assert center.locator('.res-stats strong').first.evaluate("e=>e.clientWidth>50")
    for sec in (86,10):
        page.evaluate(f"seconds={sec}")
        click("Pindai ulang")
        center.get_by_text(str(sec)+" s",exact=True).wait_for()
    center.get_by_text("Kemungkinan bootloop").wait_for()
    center.locator('select[aria-label=Symptom]').select_option("2")
    assert "system yang kosong" in center.inner_text()
    click("Forge AI")
    click("Baca log ADB")
    center.get_by_text("Layanan sistem bermasalah",exact=False).first.wait_for()
    click("Siapkan di Forge AI")
    draft=page.locator(".ai-input textarea").input_value()
    assert "PRIVATE" not in draft and "example.net" not in draft and "X6882" in draft
    page.locator('button[title="Close AI"]').click()
    assert not page.evaluate("calls.some(([c])=>c==='ai_ask')")
    click("Bootloop")
    page.locator("header select").select_option("fastbootFB123")
    center.get_by_text("Fastbootd",exact=True).wait_for()
    assert "kehabisan percobaan" in center.inner_text()
    assert "mt6789" not in center.inner_text()
    assert not center.get_by_text("Periksa boot asli").count()
    page.locator("header select").select_option("adbLOCK")
    center.get_by_text("ADB unauthorized",exact=True).wait_for()
    page.locator("header select").select_option("adbOTA")
    center.get_by_text("Recovery · ADB sideload",exact=True).wait_for()
    click("Firmware")
    click("Pilih berkas")
    center.locator('input[aria-label="Codename"]').fill("wrong")
    center.locator('input[aria-label="SHA-256"]').fill("a"*64)
    assert not center.get_by_text("Lanjut ke pemeriksaan Full OTA").count()
    center.locator('input[aria-label="Codename"]').fill("sky")
    center.locator('input[aria-label="SHA-256"]').fill("b"*64)
    assert not center.get_by_text("Lanjut ke pemeriksaan Full OTA").count()
    center.locator('input[aria-label="SHA-256"]').fill("a"*64)
    center.get_by_text("Lanjut ke pemeriksaan Full OTA").wait_for()
    fits()
    click("Lanjut ke pemeriksaan Full OTA")
    assert page.locator('input[placeholder="ro.product.device"]').input_value()=="sky"
    assert page.locator('input[placeholder^="SHA-256"]').input_value()=="a"*64
    assert "official.zip" in page.locator(".flash").inner_text()
    page.locator('aside button[title="Rescue Center"]').click()
    page.locator("header select").select_option("")
    click("Hardbrick")
    center.get_by_text("Belum terlihat BROM",exact=False).wait_for()
    page.evaluate(r"""ports=[{id:"USB\\VID_0E8D&PID_0003\\PRIVATE-THREE",mode:"MediaTek BROM",code:28},{id:"USB\\VID_05C6&PID_9008\\TEST",mode:"Qualcomm EDL 9008",code:0}]""")
    click("Pantau 30 dtk")
    center.locator(".res-port").first.wait_for()
    assert "Driver belum tersedia" in center.inner_text()
    assert "PRIVATE-THREE" not in center.inner_text()
    page.evaluate('ports=ports.slice(0,1)')
    center.get_by_text("Sudah terputus", exact=False).wait_for()
    center.locator('button').filter(has_text="Hentikan").click()
    fits()
    page.set_viewport_size({"width":1080,"height":680})
    shot("ports")
    click("Periksa driver")
    center.locator('.drivers select.wide option[value^="USB"]').wait_for(state="attached")
    page.wait_for_function("document.querySelector('.drivers select.wide').value.includes('0E8D')")
    assert page.evaluate("""calls.every(([c,x])=>c!=='flash_image'&&
     (c!=='firmware'||x.action==='inspect')&&(c!=='driver_action'||x.action==='scan')&&
     (c!=='execute'||!['reboot','sideload','flash','erase'].includes(x.args[0])))""")
    assert not errors,errors
    print("PASS Rescue USB history, status, uptime, Fastbootd, slots, driver match, OTA checks, AI privacy, read-only flows")
    browser.close()
