"""Check the Tau career through the real Journal template and sheet handlers."""
from pathlib import Path
import json, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python3','-m','http.server','8766','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try:
            urllib.request.urlopen('http://127.0.0.1:8766/',timeout=1)
            break
        except OSError:
            time.sleep(.05)
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1100})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
        page.goto('http://127.0.0.1:8766/tests/inventory-ui.html')
        page.wait_for_function('window.ready===true')
        page.evaluate('''async()=>{
          const {applyOriginDerived}=await import('../origins/runtime.mjs');
          actor._source={system:structuredClone(actor.system)};
          const patch=(obj,data)=>{for(const [path,value] of Object.entries(data)){const keys=path.split('.'),last=keys.pop();let at=obj;for(const key of keys)at=at[key]??={};at[last]=structuredClone(value)}};
          const refresh=async()=>{const ctx=await sheet._prepareContext({});document.querySelector('#sheet').innerHTML=window.template(ctx);await sheet._onRender(ctx,{})};
          actor.update=async data=>{for(const [key,value] of Object.entries(data)){if(key.startsWith('system.'))patch(actor._source,{[key]:value});else patch(actor,{[key]:value})}actor.system=structuredClone(actor._source.system);applyOriginDerived(actor);await refresh()};
          actor.setFlag=async(ns,key,value)=>actor.update({['flags.'+ns+'.'+key]:value});
          sheet.activeTab='journal';await actor.update({});
        }''')
        page.locator('[data-gwcs-origin-key="career"] [data-gwcs-origin-select]').select_option('Воин Огня тау')
        page.wait_for_function("actor.system.bio.originPath.career.value==='Воин Огня тау'")
        assert page.locator('[data-origin-roll="fate"]').count()==0
        assert '1 по книге' in page.locator('.gwcs-origin-die').filter(has=page.locator('[data-action="gwOriginApplyFate"]')).inner_text()
        page.locator('[data-origin-row="career"][data-origin-branch="aptitude"]').select_option('Умелый охотник')
        page.locator('[data-origin-row="career"][data-origin-branch="mainGun"]').select_option('rifle')
        page.locator('[data-origin-row="career"][data-action="gwOriginConfirm"]').click()
        page.wait_for_function("actor.flags.koronus.originConfirmed.career==='Воин Огня тау'")
        assert page.evaluate('actor.system.fate.max')==1
        assert page.evaluate("actor.flags.koronus.combatData.weapons.filter(w=>w.bookTemplate==='Фотонная граната тау').length")==3
        assert page.evaluate("actor.flags.koronus.combatData.armorItems.some(a=>a.profileId==='tauCombatArmor')")
        page.locator('[data-origin-row="career"][data-action="gwOriginUndo"]').click()
        page.wait_for_function("actor.flags.koronus.originConfirmed.career==='' && !actor.flags.koronus.combatData.weapons.some(w=>w.originRow==='career')")
        assert not errors,errors
        print(json.dumps({'tau_career_confirm_undo':True,'fixed_fate':True,'starting_equipment':True,'page_errors':errors},ensure_ascii=False))
        browser.close()
finally:
    server.terminate()
