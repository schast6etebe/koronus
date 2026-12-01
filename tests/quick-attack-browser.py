from playwright.sync_api import sync_playwright
from pathlib import Path
import os
out=Path(os.environ.get('KORONUS_VALIDATION','/tmp/koronus-validation'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1250,'height':950});errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
 page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?narrative=1');page.wait_for_function('window.ready===true')
 assert page.locator('[data-action="gwEncounter"]').count()==0
 assert page.locator('[data-roll="damage"]').count()==1
 before=page.evaluate('dialogs.length');page.evaluate('rollQueue.push(30)')
 page.locator('[data-roll="attack"]').click()
 assert page.locator('[name="fireMode"]').count()==1
 assert page.locator('[name="modifier"]').count()==1
 page.locator('[data-dialog-submit]').click()
 page.wait_for_function('actor.flags.koronus.combatData.weapons[0].ammo===29')
 assert page.evaluate('dialogs.length')==before+1
 assert page.locator('.test-dialog').count()==0
 assert 'd100: 30' in page.locator('#journal').inner_text()
 page.evaluate('rollQueue.push(8)')
 page.locator('[data-roll="damage"]').click()
 page.wait_for_function('actor.flags.koronus.weaponPendingDamage?.consumed===true')
 assert page.evaluate('dialogs.length')==before+1
 page.screenshot(path=str(out/'quick-attack.png'))
 page.evaluate('switchRole("player")');page.evaluate('rollQueue.push(70)')
 page.locator('[data-roll="attack"]').click()
 page.locator('[data-dialog-submit]').click()
 page.wait_for_function('actor.flags.koronus.combatData.weapons[0].ammo===28')
 assert page.evaluate('dialogs.length')==before+2
 assert not errors,errors
 print('PASS: actual sheet: attack mode and optional modifier in one dialog, separate damage without a second dialog; GM and player use the narrative weapon without targets or tokens.')
 b.close()
