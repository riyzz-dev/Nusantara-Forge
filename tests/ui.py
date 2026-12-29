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
 page.add_init_script("""localStorage.seen='1';window.isTauri=true;window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}};window.calls=[];window.__TAURI_INTERNALS__={transformCallback:()=>1,invoke:async(c,x)=>{
 calls.push([c,x]);
 if(c==='ai_assets')return {engine:false,model:false,dir:'ForgeAI',cpu:2,ram:4096,free:2048,partial:0}
 if(c==='ai_ask')return 'Test answer'
 if(c==='official_release')return '0.3.1';
 if(c==='upgrade')return {newer:true,manifest:{version:'0.3.2',size:1048576,sha256:'a'.repeat(64)}};
 if(c==='driver_action'){
  if(x.action==='scan')return [{name:'Infinix',id:'TEST',code:28,signed:false}];
  if(x.action==='updates')return [{title:'USB test',id:'GUID',size:1024,accepted:true}];
  if(x.action==='windows')return {state:window.state||'verify'}
 }
 if(c==='partitions')return {product:'ABC','current-slot':'b','partition-size:boot_b':'0x4000000'};
 if(c==='firmware')return x.action==='inspect'?{kind:'Folder',entries:['C:/boot.img','C:/vendor_boot.img']}:{serial:x.serial,product:x.device,target:'OTA',length:128,sha:x.digest,tool:'adb'};
 if(c==='execute'&&x.args.join(' ')==='shell pm list packages')return 'package:org.example.app';
 if(c==='locate')return 'C:/tools/'+x.name+'.exe';
 if(c==='execute'&&x.args[0]==='devices'&&x.name==='fastboot'&&window.failFB)throw 'driver unavailable';
 if(c==='execute'&&x.args[0]==='devices')return x.name==='fastboot'?'TEST123 fastboot':'PHONE device model:Infinix_X6882\\nREC sideload';
 if(c==='plugin:dialog|open')return x.options?.directory?'C:/images':window.file||'C:/images/boot.img';
 if(c==='plugin:dialog|message')return window.yes?'Ok':'Cancel';
 if(c==='flash_image')return {serial:x.serial,product:'DEMO',target:'boot_b',length:8388608,capacity:67108864,tool:'C:/tools/fastboot.exe',sha:'a'.repeat(64)};
 if(c==='execute'&&x.args[0]==='shell')return 'level: 90';
 return ''
 }}""")
 page.goto('http://127.0.0.1:'+str(server.server_port))
 def click(x):page.get_by_role('button',name=x,exact=True).first.click()
 page.wait_for_selector('header select option[value="fastbootTEST123"]',state='attached')
 for w,h in [(1080,680),(800,540)]:
  page.set_viewport_size({"width":w,"height":h})
  for i in range(13):
   page.locator('aside button').nth(i).click()
   assert page.locator('article').evaluate('e=>e.scrollWidth<=e.clientWidth'),(i,w)
 page.locator('header select').select_option('adbPHONE')
 click("Ringkasan")
 page.wait_for_selector(".phone-brand[alt='Infinix']")
 click("Driver Manager")
 page.wait_for_function("document.querySelectorAll('.vendor-mark').length===11 && [...document.querySelectorAll('.vendor-mark')].every(x=>x.complete&&x.naturalWidth>0)")
 page.locator("aside button[title='Forge AI']").click()
 click("ADB unauthorized")
 page.get_by_text("ADB · Unauthorized",exact=True).wait_for()
 assert not page.evaluate("calls.some(([c])=>c==='ai_ask')")
 click("Pengaturan")
 page.locator('input[placeholder^="https://"]').fill('https://example.invalid/v1/chat/completions')
 page.locator('input[placeholder="Model ID"]').fill('test-model')
 page.locator('input[placeholder="API key"]').fill('private-test')
 click("Diagnosis")
 page.locator('.ai-input select').select_option("online")
 page.locator('.ai-input textarea').fill("cek masalahku PHONE abc@mail.test 192.168.5.6")
 page.locator('button[title=Kirim]').click()
 page.locator('.ai-review').wait_for()
 assert not page.evaluate("calls.some(([c])=>c==='ai_ask')")
 safe=page.locator('.ai-review textarea').input_value()
 assert not any(x in safe for x in ['PHONE','abc@mail.test','192.168.5.6'])
 click("Batal")
 assert not page.evaluate("calls.some(([c])=>c==='ai_ask')")
 page.locator('button[title=Kirim]').click()
 click("Kirim ke server")
 page.get_by_text("Test answer",exact=True).wait_for()
 assert page.evaluate("calls.filter(([c])=>c==='ai_ask').length===1")
 assert page.evaluate("!JSON.stringify(localStorage).match(/masalahku|private-test|Test answer/)")
 page.locator('button[title=Floating]').click()
 page.wait_for_selector('.forge-ai.floating')
 page.locator('button[title=Sidebar]').click()
 page.wait_for_selector('.forge-ai.right')
 page.locator('button[title="Close AI"]').click()
 page.locator("aside button[title='Forge AI']").click()
 assert page.locator('.exchange').count()==0
 click("Panduan")
 click("Lanjut")
 page.get_by_text('Periksa USB',exact=True).wait_for()
 click("Diagnosis")
 page.locator(".ai-input select").select_option("auto")
 page.locator('input[type=file]').set_input_files({"name":"test.log","mimeType":"text/plain","buffer":b"insufficient_storage"})
 page.locator('.ai-input summary').wait_for()
 page.locator('button[title=Kirim]').click()
 click("Isi terminal tanpa menjalankan")
 assert page.locator("article form input").input_value()=="shell df -h /data"
 assert not page.evaluate("calls.some(([c,x])=>c==='execute'&&x.args.join(' ')==='shell df -h /data')")
 print("PASS brand SVGs, AI offline checks, staged diagnostic, chat privacy, consent and redaction, panels and tutorial")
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
 click("Muat aplikasi")
 click("org.example.app")
 a=page.evaluate("calls.filter(([c,x])=>c==='execute'&&x.name==='scrcpy').pop()[1].args")
 assert '--start-app=org.example.app' in a and '--fullscreen' not in a and '--new-display=1280x720' in a
 page.locator('header select').select_option('fastbootTEST123')
 click('Flash Center')
 click("Baca partisi")
 page.get_by_text('64.00 MiB',exact=True).wait_for()
 click("Folder")
 page.get_by_text("vendor_boot.img",exact=True).wait_for()
 click('Pilih .img')
 click('Periksa')
 page.wait_for_selector('input[placeholder="FLASH boot_b"]')
 assert page.get_by_role('button',name='Flash boot_b').is_disabled()
 page.locator(".review input[type=checkbox]").check()
 page.locator("input[placeholder='FLASH boot_b']").fill("FLASH boot_b")
 click("Flash boot_b")
 page.wait_for_function("calls.some(([c])=>c==='plugin:dialog|message')")
 assert page.evaluate("calls.filter(([c])=>c==='flash_image').length===1")
 page.locator('header select').select_option('adbREC')
 click("Full OTA")
 page.evaluate("window.file='C:/update.zip'")
 click("Pilih ZIP resmi")
 page.locator('input[placeholder="ro.product.device"]').fill("sky")
 assert page.get_by_role("button",name="Periksa",exact=True).is_disabled()
 page.locator('input[placeholder^="SHA-256"]').fill("b"*64)
 click("Periksa")
 page.locator('input[placeholder="OTA sky"]').wait_for()
 page.locator('input[placeholder="ro.product.device"]').fill("wrong")
 assert not page.locator(".review").count()
 assert page.evaluate("!calls.some(([c,x])=>c==='firmware'&&x.expected)")
 click("Driver Manager")
 page.get_by_text("Driver belum tersedia",exact=True).wait_for()
 for state in ("verify","active"):
  page.evaluate("window.yes=true;window.state='"+state+"'")
  click("Cari driver")
  page.locator("section").filter(has_text="USB test").last.get_by_role("button",name="Unduh & pasang").click()
  page.locator(".output").wait_for()
  assert ("berhasil terpasang" in page.locator(".output").inner_text())==(state=="active")
 page.evaluate("window.yes=false;window.file=''")
 click("Riwayat")
 page.get_by_text('USB test',exact=True).first.wait_for()
 print('PASS USB detection, install states, history, app windows, OTA reset, folder')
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
 assert '0.3.2' in page.locator("header .newRelease").inner_text()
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
