"""Real character sheet with simulated Foundry API; ammunition and armor UI flow."""
from pathlib import Path
import subprocess,time,urllib.request,json
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
out=root.parent/'koronus-validation'/'0.25.0';out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen(['python3','-m','http.server','8770','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen('http://127.0.0.1:8770/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1380,'height':980});errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8770/tests/inventory-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("switchCategory('ammunition')")
  assert page.locator('[data-action="gwEquipmentCategory"]').count()==5
  page.locator('[data-operation="add"][data-action="gwAmmunitionManage"]').click()
  page.locator('[data-stock-search]').fill('Фраг')
  assert page.locator('[name="key"] option').count()>=2
  page.locator('[name="key"]').select_option('profile:fragGrenade')
  page.locator('[name="quantity"]').fill('3');page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.flags.koronus.combatData.ammunition[0].quantity===3')
  assert 'Фраг-граната' in page.locator('.kor-category-ammunition').inner_text()
  page.screenshot(path=str(out/'ammunition-inventory.png'),full_page=True)
  page.evaluate("switchSection('weapons')")
  page.locator('[data-action="gwWeaponCatalog"]').click()
  page.locator('[data-book-search]').fill('Мезоа')
  page.locator('[data-book-weapon]:visible').filter(has_text='Гранатомёт «Мезоа»').click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons.length===1')
  assert page.evaluate('actor.flags.koronus.combatData.weapons[0].ammo')==0
  page.locator('[data-action="gwWeaponEquip"]').click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons[0].equipped===true')
  page.locator('[data-action="gwWeaponRoll"][data-roll="reload"]').click()
  page.locator('[name="ammoProfile"]').select_option('fragGrenade')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons[0].ammo===1')
  assert page.evaluate('actor.flags.koronus.combatData.ammunition[0].quantity')==2
  assert page.evaluate('actor.flags.koronus.combatData.weapons[0].ammoProfile')=='fragGrenade'
  page.screenshot(path=str(out/'loaded-launcher.png'),full_page=True)
  page.add_style_tag(url='http://127.0.0.1:8770/combat/hud.css')
  page.evaluate('''async()=>{const member={id:'c1',actor,initiative:12,getFlag:()=>null};game.combat={id:'c',combatants:[member],combatant:member,turn:0,round:1,started:true};const {renderCombatHUD}=await import('../combat/hud.mjs');renderCombatHUD()}''')
  assert page.locator('#koronus-combat-hud [data-ammo]').count()==1
  assert page.locator('#koronus-combat-hud [data-ammo]').input_value()=='fragGrenade'
  assert 'запас 2' in page.locator('#koronus-combat-hud [data-ammo]').inner_text()
  page.locator('#koronus-combat-hud [data-ammo]').select_option('smokeGrenade')
  assert page.locator('#koronus-combat-hud [data-ammo]').input_value()=='smokeGrenade'
  page.screenshot(path=str(out/'hud-ammunition-choice.png'),full_page=True)
  page.evaluate('game.combat=null;document.querySelector("#koronus-combat-hud")?.remove()')
  page.evaluate("switchSection('armor')")
  page.locator('[data-action="gwArmorCatalogue"]').click()
  page.locator('[data-armor-search]').fill('Броненосец')
  assert page.locator('[data-armor-profile]:visible').count()==1
  page.locator('[data-armor-profile="ironclad"]').click()
  page.wait_for_function('actor.flags.koronus.combatData.armorItems.length===1')
  assert page.evaluate('actor.flags.koronus.combatData.armorItems[0].profileId')=='ironclad'
  assert not errors,errors
  (out/'ammo-armor-browser.json').write_text(json.dumps({'ammunitionInventory':True,'launcherReload':True,'armorCatalog':True,'pageErrors':errors},ensure_ascii=False,indent=2))
  browser.close()
  print('PASS ammunition inventory, compatible launcher reload, addon armor search; no page errors')
finally:
 server.terminate();server.wait(timeout=5)
