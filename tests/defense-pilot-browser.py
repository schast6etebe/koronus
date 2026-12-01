"""Actor sheet shows Ace pilot access and toughness beside armour."""
from pathlib import Path
import subprocess,time,urllib.request
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1];port=8768
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen(f'http://127.0.0.1:{port}/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1380,'height':980});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto(f'http://127.0.0.1:{port}/tests/inventory-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("async()=>{actor.flags.koronus.talents={ace:{name:'Ас'}};sheet.activeTab='overview';sheet.render();await window.renderPromise}")
  panel=page.locator('.gwcs-known-panel').filter(has=page.get_by_role('heading',name='Пилотирование'))
  assert panel.count()==1
  assert 'Базовый' in panel.inner_text()
  page.evaluate("async()=>{sheet.activeTab='combat';await switchSection('armor')}")
  assert page.locator('.gwcs-armor-zone').count()==6
  assert all('4 + 0 = 4' in x for x in page.locator('.gwcs-armor-zone strong').all_inner_texts())
  assert 'БВ 4' in page.locator('.gwcs-armor-doll svg').text_content()
  assert not errors,errors
  print('PASS Ace pilot access and 4 + 0 = 4 toughness/armour display')
  browser.close()
finally:server.terminate();server.wait()
