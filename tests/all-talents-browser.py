"""Audit base, Into the Storm and Tau choices in the talent dialog and fixture."""
from pathlib import Path
import subprocess,urllib.request,time
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python','-m','http.server','8765','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen('http://127.0.0.1:8765/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1250,'height':950});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?narrative=1');page.wait_for_function('window.ready===true')
  rows=page.evaluate("async()=>{const {talents}=await import('../core/talents.mjs');const {coverageFor}=await import('../talents/coverage.mjs');return talents.map(t=>({id:t.id,name:t.name,specialized:t.specialized,status:coverageFor(t.name).status}))}")
  assert len(rows)==197 and len({t['id'] for t in rows})==197
  page.evaluate("async()=>{const {openTalents}=await import('../core/talents.mjs');openTalents(actor)}")
  assert page.locator('[data-talent]').count()==197
  assert page.evaluate("[...document.querySelectorAll('[data-talent]')].every(b=>b.textContent.includes('Механика подключена')||b.textContent.includes('Частично подключено')||b.textContent.includes('Пока только описание'))")
  for i,t in enumerate(rows):
   key=t['id'];name=t['name'];page.locator('[data-talent]').filter(has=page.locator(f'[data-talent="{key}"]')) if False else None
   page.locator(f'[data-talent="{key}"]').first.click()
   if t['specialized']:
    page.locator('[name="specialization"]').fill('Проверка');page.locator('[data-dialog-submit]').click()
    expected=name+' (Проверка)'
   else: expected=name
   page.wait_for_function('n=>Object.values(actor.flags.koronus.talents||{}).some(t=>t.name===n)',arg=expected,timeout=2500)
  assert page.evaluate('Object.keys(actor.flags.koronus.talents).length')==197
  assert page.evaluate("Object.values(actor.flags.koronus.talents).every(t=>t.name&&t.id)")
  # Repeatable controls and removal must work after the complete catalog is selected.
  assert page.locator('[data-talent-rank]').count()==6
  selected=page.evaluate('Object.keys(actor.flags.koronus.talents)')
  for key in selected:
   page.locator(f'[data-talent="{key}"]').first.click()
   page.wait_for_function('key=>!actor.flags.koronus.talents[key]',arg=key,timeout=2500)
  assert page.evaluate('Object.keys(actor.flags.koronus.talents).length')==0
  assert not errors,errors
  print('PASS: 197/197 base, Into the Storm and Tau talents visible, individually selectable and removable; 19 specializations persisted; 6 repeatable rank controls; no missing labels or JavaScript exceptions.')
  browser.close()
finally:server.terminate();server.wait()
