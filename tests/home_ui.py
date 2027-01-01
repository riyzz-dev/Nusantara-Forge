"""Exercise Android Desktop without scrcpy and a simulated device."""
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
      if(c==='locate' && x.name==='scrcpy')return ''; if(c==='locate')return 'C:/tools/'+x.name+'.exe'
      if(c==='plugin:dialog|save')return window.destination||null
      if(c==='execute'){
        const a=x.args.join(" ")
        adb.push(a);if(a==='shell dumpsys battery')return 'level: 81'
        if(a==='devices -l')return 'PHONE device model:Infinix_X6882'
        if(a.includes('query-activities'))return 'org.example.chat/.Start\norg.example.chat/.Settings\ncom.android.settings/com.android.settings.Launcher\ncom.zhiliaoapp.musically/.Main'
      }
      return ''
    }}
    """ + open("../tests/display_mock.js").read())
    page.goto("http://127.0.0.1:"+str(server.server_port))
    def click(name):
        page.get_by_role("button",name=name,exact=True).first.click()
    def visit():
        click("Android Desktop")
        page.locator(".deskMain").last.wait_for()
        page.wait_for_function("document.querySelector('.deskDevice').innerText.includes('Mirror') && document.querySelector('header select').value==='adbPHONE'")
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
    desk.locator('.fwMessage').wait_for(state="detached")
    assert page.evaluate("forgeJobs[0].package==='com.zhiliaoapp.musically'&&forgeJobs[0].w===720 && !scrcpyCalls.length")
    assert desk.locator(".fhShort .fhReal img").count()==3
    desk.locator(".fw canvas").click()
    page.keyboard.press("a")
    page.wait_for_function("inputs.some(x=>x.startsWith('tap ')) && inputs.includes('text a')")
    for selector in ['.fwHead','.fwHandle']:
        el=desk.locator(selector)
        r=el.bounding_box()
        before=desk.locator('.fw').bounding_box()
        x,y=r['x']+12,r['y']+10
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+30,y+15,steps=4)
        page.mouse.up()
        after=desk.locator('.fw').bounding_box()
        key='x' if selector=='.fwHead' else 'width'
        assert after[key]>before[key],(selector,before,after)
    click("Maksimalkan")
    assert desk.locator(".fw").bounding_box()["width"]==780
    canvas=desk.locator(".fw canvas")
    taps=page.evaluate("inputs.filter(x=>x.startsWith('tap ')).length")
    canvas.click(position={"x":12,"y":88})
    canvas.click(button="right")
    page.mouse.wheel(0,250)
    page.wait_for_function("inputs.some(x=>x.startsWith('swipe ')) && inputs.includes('key 4')")
    assert page.evaluate("inputs.filter(x=>x.startsWith('tap ')).length")==taps
    click("Pulihkan")
    desk.locator('.fhShort').get_by_text('Setelan').click()
    page.wait_for_function("forgeJobs.length===2 && !document.querySelector('.fwMessage')")
    r1,r2=[el.bounding_box() for el in desk.locator('.fw').all()]
    assert r1['x']+r1['width']<=r2['x']
    click("Kontrol cepat")
    assert desk.locator(".fwStage").evaluate("e=>e.inert")
    desk.locator('.fhQuick select').last.select_option('200')
    shot("tray")
    click("Kecilkan volume")
    assert page.evaluate("adb.includes('shell input keyevent KEYCODE_VOLUME_DOWN')")
    page.keyboard.press('Escape')
    click("Tampilkan desktop")
    page.wait_for_function("inputs.filter(x=>x==='pause').length>=2")
    click("Fokus TikTok")
    page.wait_for_function("inputs.includes('resume')")
    assert desk.locator(".fw:visible").count()==1
    click("Susun jendela")
    assert desk.locator(".fw:visible").count()==2
    page.set_viewport_size({"width":1366,"height":728})
    click("Susun jendela")
    assert desk.locator(".fw").evaluate_all("els=>els.every(e=>{const r=e.getBoundingClientRect();return r.y>=58 && r.bottom<innerHeight-60 && r.x>=0 && r.right<=innerWidth})")
    click("Jendela terbuka")
    assert desk.locator('.fhTask').count()==2
    page.keyboard.press("Escape")
    for i in range(4):
        desk.get_by_role("button",name="Semua aplikasi",exact=True).click()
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
    page.wait_for_function("inputs.filter(x=>x==='stop').length===2 && !scrcpyCalls.length")
    assert page.locator('select[aria-label="Teks & ikon"]').input_value()=="200"
    assert not errors,errors
    print("PASS desktop apps, shortcuts, tile, focus, park, quick settings, media and return")
    b.close()
