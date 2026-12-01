"""Real sheet/template and psychic/GM controllers; narrative document mock, no canvas."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
out=Path(os.environ.get('KORONUS_VALIDATION','/tmp/koronus-validation'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1250,'height':950});errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
 page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?narrative=1&psychic=1');page.wait_for_function('window.ready===true')
 # Existing tab; GM defines schools, then learns through catalogue.
 page.locator('[data-psy="profile"]').click()
 page.locator('[name="discipline:telekinesis"]').check();page.locator('[name="discipline:telepathy"]').check();page.locator('[name="discipline:theosophy"]').check();page.locator('[data-dialog-submit]').click()
 page.wait_for_function('actor.flags.koronus.psychicProfile.disciplines.length===3')
 page.locator('[data-psy="library"]').click();assert page.locator('[data-learn]').count()==53
 page.locator('[data-psy-discipline]').select_option('theosophy');assert page.locator('[data-learn]:visible').count()==7
 page.locator('[data-psy-search]').fill('Поиск разломов');assert page.locator('[data-learn]:visible').count()==1
 page.locator('[data-psy-search]').fill('');page.locator('[data-psy-discipline]').select_option('')
 page.locator('[data-learn="forceBolt"]').click();page.wait_for_function('actor.items.some(i=>i.flags?.koronus?.psychic?.powerId==="forceBolt")')
 assert page.evaluate('actor.system.experience.used')==4500
 page.locator('[data-learn="shield"]').click();page.wait_for_function('actor.items.length===2')
 page.locator('[data-dialog-submit]').click()
 # Shield requires one cast dialog, same feature engine; no fake scene.
 shield=page.evaluate('actor.items.find(i=>i.flags.koronus.psychic.powerId==="shield").id')
 page.locator('[data-psy="cast"][data-id="'+shield+'"]').click();page.evaluate('rollQueue.push(20)');page.locator('[data-dialog-submit]').click()
 page.wait_for_function('actor.flags.koronus.featureState?.sessions?.some(s=>s.effects.some(e=>e.type==="armorAdd"&&e.value===2))')
 assert page.evaluate('typeof canvas==="undefined" && game.scenes.length===0')
 page.screenshot(path=str(out/'psychic-sheet.png'))
 # One attack window; no mandatory second consequence window.
 bolt=page.evaluate('actor.items.find(i=>i.flags.koronus.psychic.powerId==="forceBolt").id')
 before=page.evaluate('dialogs.length');page.locator('[data-psy="cast"][data-id="'+bolt+'"]').click()
 page.locator('[name="target:'+page.evaluate('enemy.uuid')+'"]').check()
 page.locator('[name="ctx:distance"]').fill('5');page.locator('[name="ctx:lineOfSight"]').select_option('true')
 page.evaluate('rollQueue.push(40,10)');page.locator('[data-dialog-submit]').click()
 page.wait_for_function('enemy.system.wounds.value===94');assert page.evaluate('dialogs.length')==before+1
 # GM mode and reversible manual wounds update (actual shared action route).
 page.locator('[data-action="gwGM"]').click();page.locator('[data-gm="toggle"]').click()
 page.wait_for_function('game.user.getFlag("koronus","gmMode")===true')
 page.locator('[name="edit:system.wounds.value"]').fill('83');page.locator('[data-gm="save"]').click()
 page.wait_for_function('actor.system.wounds.value===83')
 page.screenshot(path=str(out/'gm-controls.png'))
 page.get_by_text('Журнал ГМ · последние 20 правок',exact=True).click()
 page.locator('[data-gm="undo"]').first.click();page.wait_for_function('actor.system.wounds.value===100')
 assert page.evaluate('messages.filter(m=>m.getFlag("koronus","gmAudit")).every(m=>m.whisper.includes("gm") && !m.whisper.includes("p"))')
 for w,h in [(1250,950),(1024,768),(800,600)]:
  page.set_viewport_size({'width':w,'height':h});page.locator('[data-dialog-submit]').click();page.locator('[data-action="gwGM"]').click()
  page.locator('[data-dialog-submit]').scroll_into_view_if_needed();assert page.locator('[data-dialog-submit]').is_visible()
  page.screenshot(path=str(out/f'gm-{w}x{h}.png'))
 page.locator('[data-gm="toggle"]').click();page.wait_for_function('game.user.getFlag("koronus","gmMode")===false')
 page.locator('[data-dialog-submit]').click();page.evaluate('switchRole("player")');assert page.locator('[data-action="gwGM"]').count()==0
 assert not errors,errors
 assert not page.evaluate('warnings'),page.evaluate('warnings')
 print('PASS: 53-entry catalogue, profile, free learning, Shield through feature engine, one-window Force Bolt with real wounds, no canvas/tokens, GM toggle and manual resource update/undo, private audit, player isolation and 3 viewport sizes.')
 b.close()
