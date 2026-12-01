"""A carried grenade appears in HUD abilities and fires without equip."""
from pathlib import Path
import subprocess,time,urllib.request
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
port=8767
server=subprocess.Popen(['python','-m','http.server',str(port),'--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen(f'http://127.0.0.1:{port}/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1280,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{port}/tests/combat-ui.html')
  page.wait_for_function('window.ready===true')
  page.evaluate("""async()=>{const {BOOK_WEAPONS,weaponFromBook}=await import('../weapons/catalog.mjs');const frag=weaponFromBook(BOOK_WEAPONS.find(w=>w.name==='Фраг-граната'),'frag-test');actor.flags.koronus.combatData.weapons.push(frag);HUD.renderCombatHUD()}""")
  assert page.evaluate("actor.flags.koronus.combatData.weapons.find(w=>w.id==='frag-test').equipped") is False
  page.locator('[data-group="abilities"] summary').click()
  page.get_by_role('button',name='Метнуть · Фраг-граната').click()
  page.locator('dialog [name="fireMode"]').select_option('single')
  page.locator('dialog button[type="submit"]').click()
  page.wait_for_function("actor.flags.koronus.weaponPendingDamage?.weaponId==='frag-test'")
  assert page.evaluate("actor.flags.koronus.combatData.weapons.find(w=>w.id==='frag-test').ammo")==0
  assert not errors,errors
  print('PASS carried grenade appears in HUD abilities and attacks without equipping')
  browser.close()
finally:server.terminate();server.wait()
