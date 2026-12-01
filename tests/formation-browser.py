"""Actual sheet + HUD + initiative handlers with Foundry API fixtures."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess,urllib.request,time
root=Path(__file__).resolve().parents[1];out=root.parent/'koronus-validation'/'0.15.1';out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen(['python','-m','http.server','8765','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen('http://127.0.0.1:8765/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':1250,'height':950});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?narrative=1');page.wait_for_function('window.ready===true')
  page.evaluate("async()=>{game.combat=await CONFIG.Combat.documentClass.create({});await switchRole('player')}")
  page.locator('[data-action="gwJoinCombat"]').click()
  page.wait_for_function('game.combat.combatants.length===1')
  assert page.evaluate('game.combat.combatants[0].initiative') is None
  assert 'не брошена' in page.locator('.gwcs-initiative-actions').inner_text()
  assert page.locator('[data-action="gwJoinCombat"]').count()==0
  page.screenshot(path=str(out/'sheet-join-no-roll.png'))
  page.goto('http://127.0.0.1:8765/tests/combat-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("()=>{combat.started=false;combat.round=0;for(const c of combat.combatants)c.initiative=null;actor.flags.koronus.talents={formation:{name:'Боевое построение'}};actor.system.characteristics.intelligence.base=50;game.journal=[{id:'faction',getFlag:()=>({leaderActorId:actor.id,crewActorIds:[enemy.id]})}];HUD.renderCombatHUD()}")
  assert 'Выбор инициативы' in page.locator('#koronus-combat-hud').inner_text()
  assert page.locator('[data-op="initiative"]').is_enabled()
  page.locator('details[data-group="abilities"] summary').click();page.locator('[data-ability]',has_text='Предложить боевое построение').click()
  page.wait_for_function('combat.combatants.every(c=>c.getFlag("koronus","initiativePending"))')
  assert page.evaluate('rolls.length')==0
  assert page.evaluate('combat.combatants.every(c=>c.initiative===null)')
  assert 'Выбрать бонус и бросить' in page.locator('[data-op="initiative"]').inner_text()
  assert page.locator('[data-initiative-choice="formation"]').count()==1 # only player's private invitation
  page.screenshot(path=str(out/'formation-before-initiative.png'))
  page.evaluate("answer={choice:'formation'};rollQueue.push(12)")
  page.locator('[data-op="initiative"]').click();page.wait_for_function('combat.combatants[0].initiative===12')
  assert page.evaluate('combat.combatants[1].initiative') is None
  page.evaluate("switchUser('gm');rollQueue.push(8)")
  page.locator('[data-initiative-choice="formation"]').click();page.wait_for_function('combat.combatants[1].initiative===8')
  assert page.evaluate('combat.combatants[1].getFlag("koronus","initiativeSource").bonus')==5
  assert page.evaluate('rolls.length')==2
  page.evaluate("combat.combatants[0].initiative=6;combat.combatants[1].initiative=4;HUD.renderCombatHUD()")
  page.locator('[data-ability]',has_text='Предложить боевое построение').click();page.wait_for_function('lastWarning?.includes("уже брошена")')
  assert page.evaluate('combat.combatants.map(c=>c.initiative)')==[6,4]
  page.screenshot(path=str(out/'already-rolled-explanation.png'))
  assert not errors,errors
  print('PASS: sheet joins without token/die; HUD visible before initiative; player formation proposal -> PC player choice and NPC GM choice -> one roll each; existing 6/4 preserved with specific diagnostic. No browser exceptions.')
  browser.close()
finally:server.terminate();server.wait()
