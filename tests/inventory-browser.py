"""Actual character Handlebars + real controllers, mocked Foundry documents. Not a licensed world."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,subprocess,time,urllib.request,atexit
root=Path(__file__).resolve().parents[1]
out=Path(os.environ.get('KORONUS_VALIDATION','/tmp/koronus-validation'));out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen(['python3','-m','http.server','8772','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
atexit.register(server.terminate)
for _ in range(100):
    try:urllib.request.urlopen('http://127.0.0.1:8772/',timeout=1);break
    except OSError:time.sleep(.05)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1250,'height':950});errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
    page.goto('http://127.0.0.1:8772/tests/inventory-ui.html');page.wait_for_function('window.ready === true')
    assert page.locator('[data-action="gwEquipmentCategory"]').count()==5
    # One catalog choice creates a fully configured standard item, no general editor or feature builder.
    page.locator('[data-action="gwEquipmentCategory"][data-category="wearable"]').click()
    page.locator('[data-action="gwItemEdit"][data-group="gear"]').click()
    page.locator('[data-add-profile="preysense"]').click()
    page.wait_for_function('actor.items.length===1')
    assert page.locator('.test-dialog').count()==0
    assert page.locator('.kor-wearable-card').count()==1
    assert page.evaluate('actor.items[0].flags.koronus.equipment.features[0].id')=='preysense'
    page.locator('[data-operation="equip"]').click()
    page.wait_for_function('actor.items[0].flags.koronus.equipment.equipped === true')
    assert page.locator('.kor-wearable-card').inner_text().find('Надето')>=0
    # Unknown lighting offers a single check-scoped declaration.
    before=page.evaluate('dialogs.length');page.evaluate('void openContext()')
    page.locator('[name="lighting"]').wait_for(state='visible')
    assert page.locator('[name="modifier"]').count()==1
    page.locator('[name="lighting"]').select_option('dark');page.locator('[data-dialog-submit]').click()
    assert page.evaluate('dialogs.length')==before+1
    # Category-specific tool: no quality, hood, explosives or unrelated scanner-radius fields.
    page.evaluate("switchCategory('tool')");page.locator('[data-action="gwItemEdit"][data-group="gear"]').click()
    page.locator('[data-add-profile="combiTool"]').click();page.wait_for_function('actor.items.length===2')
    page.locator('.kor-tool-card summary').filter(has_text='Параметры предмета').click()
    page.locator('.kor-tool-card [data-action="gwItemEdit"]').click()
    for name in ['quality','hood','kg','sensorRange','thrusters']:
        assert page.locator('[name="'+name+'"]').count()==0,name
    page.locator('[data-dialog-submit]').click()
    page.evaluate('actor.system.skills.techUse.advance=1;rollQueue.push(40)')
    before=page.evaluate('dialogs.length');page.locator('.kor-tool-card [data-operation="check"]').click()
    assert page.locator('[name="skill"]').count()==0  # Known tool action already knows Tech-Use.
    if page.locator('[data-dialog-submit]').count():page.locator('[data-dialog-submit]').click()
    page.wait_for_function('messages.some(m=>(m.content||"").includes("40/50"))',timeout=5000)
    assert page.evaluate('dialogs.length') in [before,before+1]
    # Minimal drug surface and actual consumption through the common GM request queue.
    page.evaluate("switchCategory('drug')");page.locator('[data-action="gwItemEdit"][data-group="gear"]').click()
    page.locator('[data-add-profile="stimm"]').click();page.wait_for_function('actor.items.length===3')
    card=page.locator('.kor-drug-card');assert card.locator('button').count()==1
    assert 'УПОТРЕБИТЬ' in card.inner_text() and '2 ОД' in card.inner_text()
    page.evaluate('rollQueue.push(10)');card.locator('button').click()
    page.wait_for_function('actor.items[2].flags.koronus.equipment.resources.doses.value===0')
    assert page.locator('.kor-drug-card button').is_disabled()
    page.screenshot(path=str(out/'drug-panel.png'),full_page=True)
    # Full table 5-16, only concrete-model parameters, no arbitrary feature composer.
    page.evaluate("switchSection('cyber')");page.locator('[data-action="gwCyberAdd"]').click()
    assert page.locator('[data-implant-profile]').count()==33
    page.locator('[data-implant-profile="subskin"]').click()
    page.wait_for_function('actor.flags.koronus.combatData.cyber.length===1')
    assert page.locator('.test-dialog').count()==0
    assert page.evaluate('actor.flags.koronus.combatData.cyber[0].installed') is False
    page.locator('[data-operation="install"]').click()
    page.locator('[name="specialist"]').check();page.locator('[name="immediate"]').check();page.locator('[data-dialog-submit]').click()
    page.wait_for_function('actor.flags.koronus.combatData.cyber[0].installed === true')
    assert 'Особые свойства' not in page.locator('.kor-cyber-card').inner_text()
    page.evaluate("switchSection('armor')")
    assert page.locator('.kor-armor-part').count()==6
    assert page.locator('.gwcs-armor-zone').filter(has_text=' + 2 = ').count()==5
    assert page.locator('.gwcs-armor-zone').filter(has_text='Подкожная броня').count()==5
    page.screenshot(path=str(out/'armor-cyber.png'),full_page=True)
    # Clicking a real body zone opens the existing mechanical editor.
    page.locator('.kor-armor-part[data-zone="head"]').click()
    page.locator('[name="name"]').fill('Шлем');page.locator('[name="rating"]').fill('8');page.locator('[data-dialog-submit]').click()
    page.wait_for_function('actor.flags.koronus.combatData.armor.head.rating===8')
    assert page.locator('.kor-armor-part[data-zone="head"]').get_attribute('class').endswith('armor-level-3')
    page.screenshot(path=str(out/'armor-heavy-head.png'),full_page=True)
    page.evaluate("switchSection('field')");page.locator('[data-action="gwFieldEdit"]').click()
    page.locator('[name="name"]').fill('Рефрактор');page.locator('[name="rating"]').fill('50');page.locator('[name="active"]').check();page.locator('[name="source"]').fill('Реликвия');page.locator('[data-dialog-submit]').click()
    page.wait_for_function('actor.flags.koronus.combatData.field.active===true')
    assert page.evaluate('actor.flags.koronus.combatData.field.rating')==50
    page.locator('[data-action="gwFieldCatalog"]').click()
    page.locator('[name="profileId"]').select_option('rizaPersonal');page.locator('[data-dialog-submit]').click()
    page.wait_for_function('actor.flags.koronus.combatData.field.profileId==="rizaPersonal"')
    assert page.evaluate('actor.flags.koronus.combatData.field.rating')==80
    assert page.evaluate('actor.flags.koronus.combatData.field.weight')==50
    assert page.evaluate('actor.flags.koronus.combatData.field.active') is False
    page.evaluate("switchSection('armor')");page.locator('[data-action="gwArmorCatalogue"]').click()
    assert page.locator('[data-armor-profile]').count()==28
    page.locator('[data-armor-profile="feudal"]').click()
    page.wait_for_function('actor.flags.koronus.combatData.armorItems.length===1')
    assert page.evaluate('actor.flags.koronus.combatData.armorItems[0].equipped') is False
    assert page.locator('.gwcs-armor-zone').filter(has_text=' + 7 = ').count()==0
    page.locator('[data-action="gwArmorItemAction"][data-operation="equip"]').click()
    page.wait_for_function('actor.flags.koronus.combatData.armorItems[0].equipped===true')
    assert page.locator('.gwcs-armor-zone').filter(has_text=' + 7 = ').count()==5
    page.locator('[data-action="gwArmorItemAction"][data-operation="configure"]').click()
    page.locator('[name="quality"]').select_option('best');page.locator('[data-dialog-submit]').click()
    page.wait_for_function('actor.flags.koronus.combatData.armorItems[0].quality==="best"')
    assert page.locator('.gwcs-armor-zone').filter(has_text=' + 8 = ').count()==6
    page.screenshot(path=str(out/'armor-catalog-layers.png'),full_page=True)
    page.set_viewport_size({'width':823,'height':823});page.evaluate("switchSection('cyber')")
    page.locator('[data-action="gwCyberAdd"]').click();page.locator('[data-implant-profile="bionicArm"]').click()
    page.locator('[name="location"]').select_option('rightArm');page.locator('[name="quality"]').select_option('poor')
    assert page.locator('.test-dialog').evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth')
    page.locator('[data-dialog-submit]').click();page.wait_for_function('actor.flags.koronus.combatData.cyber.length===2')
    assert page.evaluate('actor.flags.koronus.combatData.cyber[1].location')=='rightArm'
    assert page.evaluate('actor.flags.koronus.combatData.cyber[1].installed') is False
    assert not errors,errors
    b.close();print('PASS: real character template, five category surfaces, single-choice item creation, one context dialog, minimal drug consumption, 33 implants, installation, six dynamic armor zones, field persistence; no page errors.')
