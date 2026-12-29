"""Run after npm run build. Only stubbed IPC, no connected phone or write."""
import os,threading,http.server
from playwright.sync_api import sync_playwright
os.chdir("dist")
server=http.server.HTTPServer(("127.0.0.1",0),http.server.SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get("CHROME"))
 page=b.new_page(viewport={"width":800,"height":540})
 page.set_default_timeout(8000)
 errors=[]
 page.on("pageerror",lambda e: errors.append(str(e)))
 page.add_init_script("""localStorage.seen='1';window.isTauri=true;window.calls=[];window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(c,x)=>{
 calls.push([c,x]);
 if(c==='official_release')return '0.2.2';
 if(c==='upgrade')return {newer:true,manifest:{version:'0.2.3',size:1048576,sha256:'a'.repeat(64)}};
 if(c==='locate')return 'C:/tools/'+x.name+'.exe';
 if(c==='execute'&&x.args[0]==='devices'&&x.name==='fastboot'&&window.failFB)throw 'driver unavailable';
 if(c==='execute'&&x.args[0]==='devices')return x.name==='fastboot'?'TEST123 fastboot':'PHONE device model:Android';
 if(c==='plugin:dialog|open')return 'C:/images/boot.img';
 if(c==='plugin:dialog|message')return 'Cancel';
 if(c==='flash_image')return {serial:x.serial,product:'DEMO',target:'boot_b',length:8388608,capacity:67108864,tool:'C:/tools/fastboot.exe',sha:'a'.repeat(64)};
 if(c==='execute'&&x.args[0]==='shell')return 'level: 90';
 return ''
 }}""")
 page.goto('http://127.0.0.1:'+str(server.server_port))
 def click(x):page.get_by_role('button',name=x,exact=True).first.click()
 page.wait_for_selector('header select option[value="fastbootTEST123"]',state='attached')
 for w,h in [(1080,680),(800,540)]:
  page.set_viewport_size({"width":w,"height":h})
  for i in range(10):
   page.locator('aside button').nth(i).click()
   assert page.locator('article').evaluate('e=>e.scrollWidth<=e.clientWidth'),(i,w)
 click('Unduhan')
 assert page.locator('button:disabled').filter(has_text='Dipakai').count()==2
 page.locator('header select').select_option('adbPHONE')
 click('Android Desktop')
 click('Mirror')
 page.wait_for_function("calls.some(([c,x])=>c==='execute'&&x.name==='scrcpy')")
 args=page.evaluate("calls.find(([c,x])=>c==='execute'&&x.name==='scrcpy')[1].args")
 print('Mirror',args)
 assert '--window-height=442' in args
 page.locator('article select').first.select_option('full')
 click('Virtual display')
 page.wait_for_function("calls.some(([c,x])=>c==='execute'&&x.args.includes('--fullscreen'))")
 page.locator('header select').select_option('fastbootTEST123')
 click('Flash Image')
 click('Pilih .img')
 click('Periksa')
 page.wait_for_selector('input[placeholder="FLASH boot_b"]')
 assert page.get_by_role('button',name='Flash boot_b').is_disabled()
 page.locator("input[type=checkbox]").check()
 page.locator("input[placeholder='FLASH boot_b']").fill("FLASH boot_b")
 click("Flash boot_b")
 page.wait_for_function("calls.some(([c])=>c==='plugin:dialog|message')")
 assert page.evaluate("calls.filter(([c])=>c==='flash_image').length===1")
 page.locator('aside button[title="Pembaruan"]').click()
 page.wait_for_function("calls.some(([c])=>c==='official_release')")
 assert not page.evaluate("calls.some(([c])=>c==='upgrade')")
 page.locator(".updates select").select_option("local")
 assert page.get_by_role("button",name="Simpan & cek").is_disabled()
 click('Pilih folder')
 page.locator('.publicKey').fill('a'*64)
 click('Simpan & cek')
 click('Pasang & mulai ulang')
 assert page.evaluate("calls.filter(([c])=>c==='upgrade').length===1")
 page.reload()
 page.wait_for_function("calls.some(([c])=>c==='upgrade')")
 page.wait_for_selector("header .newRelease")
 assert '0.2.3' in page.locator("header .newRelease").inner_text()
 page.locator('aside button[title="Pembaruan"]').click()
 click('Reset')
 assert page.evaluate('!localStorage.forgeSource')
 print("PASS source settings, release alert, cancel install, auto-check and reset")
 page.evaluate("window.failFB=true")
 page.locator('button[title="Scan"]').first.click()
 page.wait_for_selector('.scanError')
 assert page.locator('header select option[value="adbPHONE"]').count()==1
 assert page.locator('header select option[value="fastbootTEST123"]').count()==0
 page.evaluate("window.failFB=false")
 click("Coba lagi")
 page.wait_for_selector('.scanError',state='detached')
 assert not errors,errors
 print("PASS navigation, tools, mirror, fullscreen, preflight, cancel")
 b.close()
