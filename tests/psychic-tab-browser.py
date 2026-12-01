"""The Psikána tab stays visibly locked at zero PR and exposes a hover reason."""
from pathlib import Path
import subprocess, urllib.request, time
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python','-m','http.server','8765','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen('http://127.0.0.1:8765/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?psychic=1');page.wait_for_function('window.ready===true')
  page.evaluate("actor.update({'system.psy.rating':0})")
  tab=page.locator('.gwcs-tabs [data-tab="psychic"]')
  assert tab.get_attribute('aria-disabled')=='true'
  assert 'нет даже 1 пси-рейтинга' in tab.get_attribute('title')
  tab.click(force=True);assert page.locator('.gwcs-tabs [data-tab="psychic"].active').count()==0
  page.evaluate("actor.update({'system.psy.rating':1})")
  assert page.locator('.gwcs-tabs [data-tab="psychic"]').get_attribute('aria-disabled') is None
  page.locator('.gwcs-tabs [data-tab="psychic"]').click();page.wait_for_function('document.querySelector(".gwcs-tabs [data-tab=psychic]").classList.contains("active")')
  assert not errors,errors
  print('PASS: zero PR locks Psikána tab with hover reason; PR 1 unlocks it; no browser errors.')
  browser.close()
finally:server.terminate();server.wait()
