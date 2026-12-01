"""Exercise permissive psychic learning in the sheet and combat-power HUD filtering."""
from pathlib import Path
import subprocess, urllib.request, time
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = subprocess.Popen(['python', '-m', 'http.server', '8765', '--bind', '127.0.0.1'], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try:
            urllib.request.urlopen('http://127.0.0.1:8765/', timeout=1)
            break
        except OSError:
            time.sleep(.05)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1280, 'height': 960})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
        page.goto('http://127.0.0.1:8765/tests/inventory-ui.html?psychic=1')
        page.wait_for_function('window.ready===true')
        page.evaluate("()=>{actor.system.psy.rating=0;actor.system.experience.total=actor.system.experience.used;actor.flags.koronus.psychicProfile={disciplines:[],soulBound:false};game.user=game.users.get('p');psychicAPI.psychicLibrary(actor)}")
        assert page.locator('[data-learn]').count() == 53
        assert page.locator('[data-learn]:disabled').count() == 0
        assert 'справочно' in page.locator('[data-learn="telekineticWeapon"]').locator('xpath=..').inner_text()
        page.locator('[data-learn="telekineticWeapon"]').click()
        page.wait_for_function("actor.items.some(i=>i.getFlag('koronus','psychic')?.powerId==='telekineticWeapon')")
        assert page.evaluate('actor.system.experience.total===actor.system.experience.used')
        page.locator('[data-dialog-submit]').click()
        assert page.locator('[data-psy="cast"]').count() == 0
        page.evaluate('async()=>{actor.system.psy.rating=1;sheet.render();await window.renderPromise;rollQueue.push(20)}')
        page.locator('.gwcs-tabs [data-tab="psychic"]').click()
        assert page.locator('.gwcs-panel', has_text='Телекинетическое оружие').count() > 0
        page.locator('[data-psy="cast"]').click()
        page.locator('[data-dialog-submit]').click()
        page.wait_for_function("actor.getFlag('koronus','psychicState')?.casts?.some(c=>c.powerId==='telekineticWeapon')")
        assert page.evaluate("async()=>{const {activeCasts}=await import('../psychic/model.mjs');return activeCasts(actor).some(c=>c.powerId==='telekineticWeapon')}")
        page.goto('http://127.0.0.1:8765/tests/combat-ui.html')
        page.wait_for_function('window.ready===true')
        page.evaluate("""()=>{
          actor.system.psy.rating=1;
          actor.items=[
            {id:'bolt',type:'psychicpower',name:'Стрела силы',getFlag:()=>({powerId:'forceBolt'})},
            {id:'shield',type:'psychicpower',name:'Телекинетический щит',getFlag:()=>({powerId:'shield'})},
            {id:'augury',type:'psychicpower',name:'Авгурия',getFlag:()=>({powerId:'augury'})},
            {id:'probe',type:'psychicpower',name:'Вторжение в разум',getFlag:()=>({powerId:'mindProbe'})}
          ];actor.items.get=id=>actor.items.find(i=>i.id===id);
          HUD.renderCombatHUD();
        }""")
        page.locator('details[data-group="abilities"] summary').click()
        labels = page.locator('[data-ability]').all_inner_texts()
        assert 'Стрела силы' in labels and 'Телекинетический щит' in labels
        assert 'Авгурия' not in labels and 'Вторжение в разум' not in labels
        assert not errors, errors
        print('PASS: all 53 powers selectable; player learns at PR 0 with no XP or school, cannot cast until PR 1, then casts successfully; requirements visible; combat HUD includes attack/defense powers and excludes rituals/investigation powers.')
        browser.close()
finally:
    server.terminate()
    server.wait()
