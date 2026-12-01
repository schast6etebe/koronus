"""End-to-end controls for the 0.17 journal, catalogue, navigator and Fate HUD."""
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
  page=browser.new_page(viewport={'width':1280,'height':960});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8765/tests/inventory-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("sheet.activeTab='combat';sheet.combatSection='weapons';sheet.render()")
  page.locator('[data-action="gwWeaponCatalog"]').click()
  assert page.locator('[data-book-custom]').count()==1
  assert page.locator('[data-book-weapon]').count()>=85
  page.locator('[data-book-search]').fill('археотехнический')
  assert page.locator('[data-book-weapon]:visible').count()==1
  page.locator('[data-book-weapon]:visible').click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons.length===1')
  assert page.evaluate("actor.flags.koronus.combatData.weapons[0].ammoMax===70")
  card=page.locator('.gwcs-weapon-card').first
  assert 'Одиночный: 1 · Короткая: 3' in card.locator('.gwcs-weapon-stats').inner_text()
  assert 'Длинная' not in card.locator('.gwcs-weapon-stats').inner_text()
  card.locator('[data-action="gwWeaponEdit"]').click()
  assert page.locator('[name="mode"]').count()==0
  assert page.locator('[name="auto"]').is_disabled()
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons[0].ammoMax===70')
  card=page.locator('.gwcs-weapon-card').first
  card.locator('[data-action="gwWeaponUpgrades"]').click()
  page.locator('[data-upgrade="laserSight"]').click()
  page.wait_for_function("actor.flags.koronus.combatData.weapons[0].upgrades.includes('laserSight')")
  page.locator('[data-dialog-submit]').click()
  card=page.locator('.gwcs-weapon-card').first
  assert card.locator('[data-action="gwWeaponParameters"]').count()==0
  assert card.locator('[data-action="gwWeaponModifiers"]').count()==0
  assert card.locator('[data-action="gwWeaponTraits"]').count()==1
  assert 'ВЕС' in card.locator('.gwcs-weapon-stats').inner_text()
  assert 'МОДИФИКАТОРЫ' not in card.locator('.gwcs-weapon-stats').inner_text()
  assert card.locator('.gwcs-weapon-possession button').count()==2
  card.locator('[data-action="gwWeaponEdit"]').click()
  page.locator('[name="weight"]').fill('6.5')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function("actor.flags.koronus.combatData.weapons[0].weight===6.5")
  assert '7 кг' in page.locator('.gwcs-weapon-card').first.locator('.gwcs-weapon-stats').inner_text() # 6.5 + 0.5 кг лазерного целеуказателя
  page.locator('[data-action="gwWeaponCatalog"]').click()
  page.locator('[data-book-search]').fill('Ракетная установка')
  page.locator('[data-book-weapon]:visible').first.click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons.length===2')
  page.locator('.gwcs-weapon-card').nth(1).locator('[data-action="gwWeaponAmmo"]').click()
  page.locator('[name="ammoProfile"]').select_option('fragRocket')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function("actor.flags.koronus.combatData.weapons[1].nextAmmoProfile==='fragRocket'")
  assert page.evaluate("actor.flags.koronus.combatData.weapons[1].ammo") == 0
  page.locator('[data-action="gwWeaponCatalog"]').click()
  page.locator('[data-book-search]').fill('Нож')
  page.locator('[data-book-weapon]:visible').filter(has_text='Нож').first.click()
  page.wait_for_function('actor.flags.koronus.combatData.weapons.length===3')
  page.locator('.gwcs-weapon-card').nth(2).locator('[data-action="gwWeaponUpgrades"]').click()
  page.locator('[data-upgrade="mono"]').click()
  page.wait_for_function("!actor.flags.koronus.combatData.weapons[2].traits.includes('primitive')")
  page.locator('[data-dialog-submit]').click()
  page.evaluate("sheet.activeTab='journal';sheet.render()")
  page.locator('[data-action="gwXpTotal"]').click()
  page.locator('[name="total"]').fill('12000')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.system.experience.total===12000')
  assert page.locator('.gwcs-journal-fold').count()==1
  page.locator('[data-action="gwPurchase"]').click()
  page.locator('[name="label"]').fill('Обучение у капитана')
  page.locator('[name="cost"]').fill('2500')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function('actor.system.experience.used===7000')
  assert page.locator('.gwcs-xp-rank').count()==2
  page.locator('[data-action="gwPurchase"]').click()
  page.locator('[name="type"]').select_option('talent')
  page.locator('[name="talent"]').fill('Быстрое выхватывание')
  page.locator('[name="cost"]').fill('100')
  page.locator('[name="rank"]').select_option('2')
  page.locator('[data-dialog-submit]').click()
  page.wait_for_function("Object.values(actor.flags.koronus.talents||{}).some(t=>t.name==='Быстрое выхватывание')")
  assert 'Быстрое выхватывание' in page.locator('.gwcs-xp-rank').nth(1).text_content()
  assert page.locator('.gwcs-tabs [data-tab="navigator"]').get_attribute('aria-disabled')=='true'
  page.evaluate("async()=>{await actor.update({'system.bio.originPath.career.value':'Навигатор'});sheet.activeTab='navigator';sheet.render();await window.renderPromise}")
  assert page.locator('.gwcs-tabs [data-tab="navigator"]').get_attribute('aria-disabled') is None
  page.locator('[data-navigator="library"]').click()
  assert page.locator('[data-navigator-learn]').count()==8
  assert page.locator('.kor-navigator-library').evaluate('(el)=>el.scrollWidth<=el.clientWidth+2')
  assert page.locator('[data-navigator-learn]').first.evaluate('(el)=>el.scrollWidth<=el.clientWidth+2')
  page.locator('[data-navigator-search]').fill('Взгляд в Бездну')
  assert page.locator('[data-navigator-learn]:visible').count()==1
  page.evaluate('rollQueue.push(10)')
  page.locator('[data-navigator-learn="abyss"]').click()
  page.wait_for_function("actor.flags.koronus.navigatorPowers?.abyss?.rank===1")
  page.evaluate('rollQueue.push(20)')
  page.locator('[data-navigator="use"][data-id="abyss"]').click()
  page.wait_for_function("messages.some(m=>m.flavor?.includes('Взгляд в Бездну'))")
  page.locator('[data-navigator="library"]').click()
  page.evaluate('rollQueue.push(99,1)')
  page.locator('[data-navigator-learn="cloud"]').click()
  page.wait_for_function("actor.flags.koronus.navigatorMutations?.length===1")
  page.locator('[data-navigator="library"]').click()
  page.evaluate('rollQueue.push(99,1,16)')
  page.locator('[data-navigator-learn="gaze"]').click()
  page.wait_for_function("actor.flags.koronus.navigatorMutations?.length===2")
  assert page.evaluate("actor.flags.koronus.navigatorMutations[1].name")=='Вытянутое тело'
  assert page.locator('.gwcs-tabs [data-tab="psychic"]').get_attribute('aria-disabled')=='true'
  assert not errors,errors
  page.goto('http://127.0.0.1:8765/tests/combat-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate("""()=>{window.confirmCount=0;const old=foundry.applications.api.DialogV2.confirm;foundry.applications.api.DialogV2.confirm=async options=>{confirmCount++;return old(options)};HUD.renderCombatHUD()}""")
  before=page.evaluate('actor.system.fate.value')
  assert not page.locator('[data-group="fate"]').evaluate('(node)=>node.open')
  page.locator('[data-group="fate"] summary').click()
  page.locator('[data-op="spendFate"]').click()
  page.wait_for_function(f'actor.system.fate.value==={before-1}')
  maximum=page.evaluate('actor.system.fate.max')
  page.locator('[data-op="burnFate"]').click()
  page.wait_for_function(f'actor.system.fate.max==={maximum-1}')
  assert page.evaluate('confirmCount')==2
  assert page.evaluate("actor.flags.koronus.fateMaxOverride===actor.system.fate.max")
  assert not errors,errors
  print('PASS: book weapons, ammunition, mono, rank spending, navigator library and role, collapsed Fate spending and double-confirmed burn.')
  browser.close()
finally:server.terminate();server.wait()
