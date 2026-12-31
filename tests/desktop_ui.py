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
    window.jobs=[];window.controls=[]
    window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}}
    window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(c,x)=>{
      if(c==='desktop_window'){controls.push(x);return null}
      if(c==='official_release')return null
      if(c==='locate')return 'C:/tools/'+x.name+'.exe'
      if(c==='plugin:dialog|save')return window.destination||null
      if(c==='execute'){
        const a=x.args.join(" ")
        if(x.name==='scrcpy'){
          if(a==='--help')return localStorage.legacy?'scrcpy 2.3 --no-audio --fullscreen':'scrcpy 4.0 --fullscreen --no-audio --new-display --start-app --flex-display --video-bit-rate --gamepad --stay-awake'
          return new Promise((ok,bad)=>jobs.push({...x,ok,bad}))
        }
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
    shot("default")
    page.set_viewport_size({"width":800,"height":540})
    shot("small")
    assert page.locator("article").evaluate("e=>e.scrollWidth<=e.clientWidth")
    click("Mirror")
    page.wait_for_function("jobs.length===1")
    assert page.get_by_role("button",name="Mirror",exact=True).is_disabled()
    assert page.evaluate("jobs[0].serial==='PHONE' && jobs[0].args.every(a=>!/^--window-(width|height)/.test(a))")
    page.locator(".deskControls summary").click()
    page.locator('select[aria-label="Bentuk"]').select_option("portrait")
    page.locator('select[aria-label="DPI"]').select_option("240")
    click("Jendela mengambang")
    page.locator(".appFind input").wait_for()
    assert page.locator(".appEntry").count()==3
    page.locator(".appFind input").fill("TikTok")
    assert page.locator(".appEntry").count()==1
    page.locator(".appFind input").fill("")
    page.locator('select[aria-label="Jendela Windows"]').select_option("55")
    page.locator('select[aria-label="Teks & ikon"]').select_option("200")
    shot("apps")
    page.get_by_title("Favorit org.example.chat").click()
    click("Favorit")
    assert page.locator(".appEntry").count()==1
    click("org.example.chat")
    page.wait_for_function("jobs.length===2")
    assert page.evaluate("['--new-display=720x1280/200','--always-on-top','--no-audio','--start-app=org.example.chat'].every(x=>jobs[1].args.includes(x))")
    assert page.evaluate("!jobs[1].args.includes('--flex-display')&&jobs[1].args.some(x=>x.startsWith('--window-height='))")
    page.locator(".deskActions").last.get_by_role("button",name="Mini",exact=True).click()
    assert page.evaluate("controls[0].serial==='PHONE'&&controls[0].label==='org.example.chat'&&controls[0].action==='mini'")
    page.evaluate("jobs[0].ok(''); jobs[1].bad('encoder failure')")
    page.locator("section[role=alert] details").wait_for(state="attached")
    page.locator(".deskLive").wait_for(state="detached")
    click("Ringan · 30 FPS")
    click("Mirror")
    page.wait_for_function("jobs.length===3")
    assert page.evaluate("['--no-audio','--max-size=1280','--video-bit-rate=4M','--max-fps=30'].every(x=>jobs[2].args.includes(x))")
    page.evaluate("jobs[2].ok('')")
    click("MP4")
    page.locator(".deskLive").wait_for(state="detached")
    assert page.evaluate("jobs.length===3")
    page.evaluate("destination='C:/Video Test/record.mp4'")
    click("MP4")
    page.wait_for_function("jobs.length===4")
    assert page.evaluate("jobs[3].args.includes('--record=C:/Video Test/record.mp4')")
    page.evaluate("jobs[3].ok('')")
    page.locator(".deskNote").get_by_text("Rekaman selesai",exact=False).wait_for()
    page.evaluate("localStorage.legacy='1'")
    page.reload()
    visit()
    assert page.get_by_role("button",name="Virtual display",exact=True).is_disabled()
    assert page.locator('select[aria-label="Resolusi"]').input_value()=="1280x720"
    assert page.get_by_role("button",name="Audio",exact=True).get_attribute("aria-pressed")=="false"
    assert not errors,errors
    print("PASS Android Desktop multi-window, launchers, audio, saved settings, recording and legacy behavior")
    b.close()
