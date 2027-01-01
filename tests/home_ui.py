"""Exercise Android Desktop using simulated scrcpy processes and a simulated device."""
import http.server
import os
import threading
from playwright.sync_api import sync_playwright

os.chdir("dist")
server=http.server.HTTPServer(("127.0.0.1",0),http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROME"))
    page=b.new_page(viewport={"width":1080,"height":680})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.set_default_timeout(5000)
    page.add_init_script(r"""
    localStorage.seen='1'
    window.isTauri=true
    window.jobs=[];window.controls=[];window.tiles=[];window.adb=[]
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}}
    window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(c,x)=>{
      if(c==='desktop_tile'){tiles.push(x);return null}; if(c==='desktop_window'){controls.push(x);return null}
      if(c==='official_release')return null
      if(c==='locate')return 'C:/tools/'+x.name+'.exe'
      if(c==='plugin:dialog|save')return window.destination||null
      if(c==='execute'){
        const a=x.args.join(" ")
        if(x.name==='scrcpy'){
          if(a==='--list-apps')return 'List of apps:\n * Setelan               com.android.settings\n - TikTok                com.zhiliaoapp.musically\n - Coba Chat             org.example.chat'
          if(a==='--help')return localStorage.legacy?'scrcpy 2.3 --no-audio --fullscreen':'scrcpy 4.0 --fullscreen --no-audio --new-display --start-app --flex-display --video-bit-rate --gamepad --stay-awake --list-apps'
          return new Promise((ok,bad)=>jobs.push({...x,ok,bad}))
        }
        adb.push(a);if(a==='shell dumpsys battery')return 'level: 81'
        if(a==='devices -l')return 'PHONE device model:Infinix_X6882'
        if(a.includes('query-activities'))return 'org.example.chat/.Start\norg.example.chat/.Settings\ncom.android.settings/com.android.settings.Launcher\ncom.zhiliaoapp.musically/.Main'
      }
      return ''
    }}
    """)
    page.goto("http://127.0.0.1:"+str(server.server_port))
    def click(name):
        page.get_by_role("button",name=name,exact=True).first.click()
    def visit():
        click("Android Desktop")
        page.locator(".deskMain").last.wait_for()
        page.wait_for_function("document.querySelector('.deskDevice').innerText.includes('scrcpy ') && document.querySelector('header select').value==='adbPHONE'")
    def shot(name):
        if os.getenv("PREVIEW"):
            page.wait_for_timeout(350)
            page.screenshot(path="/tmp/desk-"+name+".png")
    visit()
    click("Buka desktop")
    desk=page.locator('dialog.fh')
    desk.locator('.fhShort').get_by_text("Coba Chat").wait_for()
    shot("home")
    assert '81%' in desk.locator('.fhRight').inner_text()
    page.set_viewport_size({"width":800,"height":540})
    page.keyboard.press('Control+k')
    box=desk.locator('.fhInput input')
    box.wait_for()
    shot("grid")
    box.fill("TikTok")
    assert desk.locator('.fhLaunch').count()==1
    click("Sematkan TikTok")
    assert page.evaluate('JSON.parse(localStorage.deskPins)[0]')=='com.zhiliaoapp.musically'
    box.press('Enter')
    desk.locator(".fhDrawer").wait_for(state="detached")
    page.wait_for_function("jobs.length===1&&tiles.length===1")
    assert page.evaluate("jobs[0].args.includes('--start-app=com.zhiliaoapp.musically')&&tiles[0].size===70")
    desk.locator('.fhShort').get_by_text('Setelan').click()
    page.wait_for_function("tiles.length===3")
    assert page.evaluate("tiles.slice(-2).every((a,i)=>a.count===2&&a.index===i)&&jobs[1].args.includes('--no-audio')")
    click("Kontrol cepat")
    assert page.evaluate("controls.filter(x=>x.action==='park').length===2")
    desk.locator('.fhQuick select').last.select_option('200')
    shot("tray")
    click("Kecilkan volume")
    assert page.evaluate("adb.includes('shell input keyevent KEYCODE_VOLUME_DOWN')")
    page.keyboard.press('Escape')
    page.wait_for_function("controls.filter(x=>x.action==='reveal').length===2")
    click("Tampilkan desktop")
    click("Fokus TikTok")
    assert page.evaluate("controls.at(-1).action==='focus' && controls.at(-1).label==='com.zhiliaoapp.musically'")
    click("Susun jendela")
    page.wait_for_function("tiles.length===5&&tiles.at(-1).size===70")
    click("Jendela terbuka")
    assert desk.locator('.fhTask').count()==2
    page.keyboard.press("Escape")
    for i in range(4):
        click("Semua aplikasi")
        box.fill("TikTok")
        page.keyboard.press("Escape")
        desk.locator(".fhDrawer").wait_for(state="detached")
        assert desk.is_visible()
        click("Kontrol cepat")
        page.keyboard.press("Escape")
        desk.locator(".fhQuick").wait_for(state="detached")
        assert desk.is_visible()
    click("Kembali ke Forge")
    assert not desk.count()
    assert page.locator('select[aria-label="Teks & ikon"]').input_value()=="200"
    assert not errors,errors
    print("PASS desktop apps, shortcuts, tile, focus, park, quick settings, media and return")
    b.close()
