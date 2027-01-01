"""Simulate delayed ADB replies, disconnects and window controls without touching a phone."""
import http.server
import os
import threading
from playwright.sync_api import sync_playwright

os.chdir("dist")
server = http.server.HTTPServer(("127.0.0.1", 0), http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(viewport={"width": 800, "height": 540})
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(r"""
    localStorage.seen='1'
    window.isTauri=true
    window.phone='A device model:Phone_A'
    window.jobs=[];window.tiles=[];window.controls=[];window.delay={}
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}}
    window.__TAURI_INTERNALS__={metadata:{currentWebview:{label:"main"},currentWindow:{label:"main"}},transformCallback:()=>1,invoke:async(c,x)=>{
      if(c==='desktop_tile'){tiles.push(x);return}
      if(c==='desktop_window'){controls.push(x);return}
      if(c==='official_release'){
        if(window.updateFailed)throw 'Network unavailable'
        return window.update||null
      }
      if(c==='locate')return 'C:/tools/'+x.name+'.exe'
      if(c!=='execute')return ''
      const a=x.args.join(" ")
      if(x.name==='scrcpy'){
        if(a==='--help')return 'scrcpy 4.0 --fullscreen --no-audio --new-display --start-app'
        return new Promise(ok=>jobs.push({...x,ok}))
      }
      if(a==='devices -l')return phone
      if(a.includes('query-activities'))return 'com.android.settings/.Main\ncom.zhiliaoapp.musically/.Main'
      if(a==='shell pm list packages -3')return new Promise(ok=>delay.apps=ok)
      if(a.includes('ls -1p'))return new Promise(ok=>delay.dir=ok)
      if(a.includes('dumpsys battery'))return 'level: 1\nscale: 2'
      return ''
    }}
    """ + open("../tests/display_mock.js").read())
    page.goto("http://127.0.0.1:"+str(server.server_port))
    page.wait_for_function("document.querySelector('header select').value==='adbA'")
    def click(name):
        if name in ("Berkas","Aplikasi"):
            page.keyboard.press("Control+k")
            page.locator(".nfDialog input").fill(name)
            page.locator(".nfResult").filter(has=page.get_by_text(name,exact=True)).first.click()
            return
        page.get_by_role('button', name=name, exact=True).first.click()
    def scan(line, selected):
        page.evaluate("line=>{phone=line;window.dispatchEvent(new Event('focus'))}", line)
        page.wait_for_function("s=>document.querySelector('header select').value===s",arg=selected)
    checks = {}
    page.wait_for_function("document.querySelector('.metrics h2').innerText.includes('%')")
    checks["scaled battery"] = page.locator(".metrics h2").first.inner_text()=="50%"
    click("Android Desktop")
    click("Buka desktop")
    desk = page.locator('dialog.fh')
    desk.locator(".fhShort").get_by_text("TikTok").click()
    page.wait_for_function("forgeJobs.length===1")
    initial=desk.locator(".fw").bounding_box()["height"]
    click("Kontrol cepat")
    desk.locator(".fhQuick select").nth(2).select_option("55")
    page.keyboard.press("Escape")
    click("Susun jendela")
    page.wait_for_function("h=>document.querySelector('.fw').offsetHeight<h",arg=initial)
    checks['manual tiling retains Mini'] = desk.locator(".fw").bounding_box()["height"]<initial
    page.keyboard.press("Control+k")
    box = desk.locator('.fhInput input')
    box.fill("tiktok")
    page.keyboard.press("Escape")
    page.keyboard.press("Control+k")
    checks["reopen search via keyboard"] = bool(box.count())
    if not box.count():
        click("Semua aplikasi")
    checks['clear stale search'] = box.input_value()==""
    box.fill("")
    box.press('Enter')
    checks['no launch on empty Enter'] = page.evaluate("forgeJobs.length===1")
    if desk.locator(".fhDrawer").count():
        page.keyboard.press("Escape")
    click("Susun jendela")

    click("Kembali ke Forge")
    page.wait_for_timeout(520)
    checks['no tile after closing desktop'] = page.evaluate("inputs.includes('stop')")
    click("Buka desktop")
    scan('', '')
    scan('B device model:Phone_B','adbB')
    page.wait_for_timeout(160)
    checks["no automatic desktop on a different phone"] = not desk.count()
    if desk.count():
        click("Kembali ke Forge")
    page.evaluate("jobs.forEach(j=>j.ok(''))")
    click("Berkas")
    page.get_by_role("button",name="Open",exact=True).first.click()
    page.wait_for_function("!!delay.dir")
    click("Aplikasi")
    page.locator("article").get_by_role("button",name="Scan",exact=True).first.click()
    page.wait_for_function("!!delay.apps")
    scan('', '')
    scan('C device model:Phone_C','adbC')
    page.evaluate(r"""delay.apps('package:org.phoneb.old'); delay.dir('old-file.txt')""")
    page.wait_for_timeout(150)
    checks['no stale app list'] = "org.phoneb.old" not in page.locator("article").inner_text()
    click("Berkas")
    checks['no stale file list'] = "old-file.txt" not in page.locator("article").inner_text()
    page.locator("aside button[title='Pembaruan']").click()
    page.evaluate("window.update={version:'1.0.0',direct:true}")
    click("Simpan & cek")
    page.get_by_text("Periksa & pasang",exact=False).wait_for()
    page.evaluate("window.updateFailed=true")
    click("Simpan & cek")
    page.get_by_text("Network unavailable",exact=True).wait_for()
    checks['no stale install prompt'] = page.get_by_text("Periksa & pasang",exact=False).count()==0
    print(checks)
    assert not errors, errors
    assert all(checks.values()), [k for k,v in checks.items() if not v]
    print("PASS device isolation, desktop shortcuts, tile lifecycle, battery and update results")
    browser.close()
