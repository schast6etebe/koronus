"""Real templates/controllers with a Foundry API fixture; not a licensed world."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, urllib.request, time
root=Path(__file__).resolve().parents[1]
out=root.parent/'koronus-validation'/'0.15.0';out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen(['python','-m','http.server','8765','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try: urllib.request.urlopen('http://127.0.0.1:8765/',timeout=1);break
  except OSError: time.sleep(.05)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=b.new_page(viewport={'width':1250,'height':950});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?narrative=1');page.wait_for_function('window.ready===true')
  assert page.locator('.gwcs-stats').count()==1
  page.evaluate("async()=>{const t=await import('../core/talents.mjs');t.openTalents(actor)}")
  page.locator('[data-talent-search]').fill('молниеносная атака')
  page.locator('[data-talent][data-name="молниеносная атака"]').click()
  page.locator('[data-talent-search]').fill('крепкое телосложение')
  page.locator('[data-talent][data-name="крепкое телосложение"]').click()
  page.locator('[data-talent-rank]').fill('3');page.locator('[data-talent-search]').click()
  page.wait_for_function('Object.values(actor.flags.koronus.talents).some(t=>t.rank===3)')
  page.locator('[data-talent-search]').fill('одарённый');page.locator('[data-name="одарённый"]').click()
  page.locator('[name="specialization"]').fill('Медика');page.locator('[data-dialog-submit]').click()
  page.wait_for_function('Object.values(actor.flags.koronus.talents).some(t=>t.name==="Одарённый (Медика)")')
  page.locator('[data-talent-search]').fill('молниеносная атака')
  assert 'Механика подключена' in page.locator('[data-talent][data-name="молниеносная атака"]').inner_text()
  page.screenshot(path=str(out/'talents-selector.png'));page.locator('[data-dialog-submit]').click()
  page.evaluate("async()=>{actor.flags.koronus.talents.sniper={name:'Снайпер'};await switchRole('player');rollQueue.push(20)}")
  page.locator('[data-roll="attack"]').click()
  assert page.locator('[name="calledZone"]').count()==1
  page.locator('[name="calledZone"]').select_option('head');page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.flags.koronus.weaponPendingDamage?.calledZone==="head"')
  page.evaluate("async()=>{const w=actor.flags.koronus.combatData.weapons[0];await actor.update({'flags.koronus.combatData.weapons':[{...w,kind:'melee',weaponClass:'Одноручное',name:'Цепной меч',damage:'1d10+СИЛ'}]});await switchRole('player');rollQueue.push(20,80,30)}")
  page.locator('[data-roll="attack"]').click();page.locator('[name="attackStyle"]').select_option('lightning');page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.flags.koronus.weaponPendingDamage?.attacks?.length===3')
  assert page.evaluate('actor.flags.koronus.weaponPendingDamage.hits')==2
  page.evaluate('rollQueue.push(7,8)');page.locator('[data-roll="damage"]').click();page.wait_for_function('actor.flags.koronus.weaponPendingDamage.consumed')
  assert 'Попадание 2:' in page.locator('#journal').inner_text()
  page.screenshot(path=str(out/'sheet-melee-damage.png'))
  page.goto('http://127.0.0.1:8765/tests/combat-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("()=>{actor.flags.koronus.talents={lightning:{name:'Молниеносная атака'},foresight:{name:'Дальновидность'},leap:{name:'Подскок'}};HUD.renderCombatHUD()}")
  page.locator('details[data-group="abilities"] summary').click()
  assert page.locator('[data-ability]').count()==3
  assert page.locator('[data-ability]',has_text='Молниеносная атака').count()==1
  page.locator('[data-ability]',has_text='Дальновидность').click();page.wait_for_function('actor.flags.koronus.foresightReady===true')
  page.evaluate("answer={attackStyle:'lightning',modifier:0};rollQueue.push(15,99,20)")
  page.locator('[data-op="attack"]').click();page.wait_for_function('actor.flags.koronus.weaponPendingDamage?.attacks?.length===3')
  assert page.evaluate('actor.flags.koronus.weaponActions.spent')==2
  page.evaluate('rollQueue.push(7,8)');page.locator('[data-op="damage"]').click();page.wait_for_function('actor.flags.koronus.weaponPendingDamage.consumed')
  assert page.evaluate('actor.flags.koronus.weaponActions.spent')==2
  page.screenshot(path=str(out/'hud-talents.png'))
  assert not errors,errors
  print('PASS: sheet template, catalog selection/specialization/rank, player melee series + damage, HUD active talents, one full action and no second CHD cost. No browser errors.')
  b.close()
finally:
 server.terminate();server.wait()
