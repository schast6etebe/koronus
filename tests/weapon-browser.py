"""Browser contract test; this harness is NOT a licensed Foundry world.
Run with the project served on localhost:8765 and Python Playwright/Chromium installed.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    out=Path(os.environ.get('KORONUS_VALIDATION','/tmp/koronus-validation'));out.mkdir(parents=True,exist_ok=True)
    page=browser.new_page(viewport={'width':1100,'height':1100})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8765/tests/weapon-ui.html')
    page.wait_for_function('window.ready === true')
    catalog=page.evaluate('catalog.map(p=>({id:p.id,apply:p.apply}))')
    for prop in catalog:
        weapon='sword' if prop['apply']=='melee' else 'gun'
        page.evaluate('(id)=>openWeapon(id)',weapon)
        button=page.locator('[data-property="'+prop['id']+'"]')
        button.click()
        page.wait_for_function('(id)=>actor.getFlag("koronus","combatData").weapons.some(w=>w.traits.includes(id))',arg=prop['id'])
        page.evaluate('(id)=>reopen(id)',weapon)
        assert page.locator('[data-property="'+prop['id']+'"]').get_attribute('aria-pressed')=='true',prop['id']
        page.locator('[data-property="'+prop['id']+'"]').click()
        page.wait_for_function('(id)=>!actor.getFlag("koronus","combatData").weapons.some(w=>w.traits.includes(id))',arg=prop['id'])
    page.evaluate('openWeapon("gun")')
    page.locator('[data-property="twinLinked"]').click()
    page.locator('[data-property="storm"]').click()
    page.wait_for_function('actor.getFlag("koronus","combatData").weapons[0].traits.includes("storm")')
    page.evaluate('reopen("gun")')
    assert page.locator('[data-property="twinLinked"]').get_attribute('aria-pressed')=='true'
    assert page.locator('[data-property="storm"]').get_attribute('aria-pressed')=='true'
    assert page.locator('[name="twinLinked+storm"]').count()==0
    assert 'Это +1 повторно не удваивается' in page.locator('#dialog').inner_text()
    page.locator('[data-property="twinLinked"]').click()
    page.locator('[data-property="storm"]').click()
    page.evaluate('openWeapon("sword")')
    assert page.locator('[data-property="flame"]').is_disabled()
    page.locator('[data-property="balanced"]').click()
    page.locator('[data-property="unbalanced"]').click()
    page.wait_for_function('!actor.getFlag("koronus","combatData").weapons[1].traits.includes("balanced")')
    assert page.locator('[data-property="unbalanced"]').get_attribute('aria-pressed')=='true'
    assert page.locator('[data-property="balanced"]').get_attribute('aria-pressed')=='false'
    page.locator('[data-property="balanced"]').click()
    page.wait_for_function('!actor.getFlag("koronus","combatData").weapons[1].traits.includes("unbalanced")')
    page.evaluate('game.user.isGM=true;openWeapon("gun")')
    page.locator('[data-property="blast"]').click()
    page.locator('[name="radius"]').fill('6')
    page.locator('[name="radius"]').dispatch_event('change')
    page.wait_for_function('actor.getFlag("koronus","combatData").weapons[0].propertyParameters.radius===6')
    page.evaluate('reopen("gun")')
    assert page.locator('[name="radius"]').input_value()=='6'
    for prop,field,value in [('proven','proven','3'),('overcharge','overcharge','8')]:
        page.locator('[data-property="'+prop+'"]').click()
        page.locator('[name="'+field+'"]').fill(value)
        page.locator('[name="'+field+'"]').dispatch_event('change')
        page.wait_for_function('([key,n])=>actor.getFlag("koronus","combatData").weapons[0].propertyParameters[key]===n',arg=[field,int(value)])
        page.evaluate('reopen("gun")')
        assert page.locator('[name="'+field+'"]').input_value()==value
        page.locator('[data-property="'+prop+'"]').click()
    # Reproduce the user's cropped dialog on a compact viewport: every control and footer is reachable.
    for width,height in [(1280,900),(823,823),(540,720)]:
        page.set_viewport_size({'width':width,'height':height})
        page.evaluate('openWeapon("gun")')
        pane=page.locator('.dialog-content')
        assert pane.evaluate('(e)=>e.scrollHeight>e.clientHeight')
        pane.evaluate('(e)=>e.scrollTop=e.scrollHeight')
        assert page.locator('[name="radius"]').is_visible()
        page.locator('[data-property="shocking"]').click()
        page.wait_for_timeout(30)
        assert pane.evaluate('(e)=>e.scrollTop>0')
        assert page.locator('footer').evaluate('(e)=>e.getBoundingClientRect().bottom<=innerHeight')
    page.screenshot(path=str(out/'weapon-properties-small.png'))
    page.set_viewport_size({'width':1100,'height':1100})
    page.evaluate('openGear()')
    for feature in page.evaluate('gearCatalog.map(f=>({id:f.id,page:f.source.page}))'):
        button=page.locator('[data-gear-feature="'+feature['id']+'"]')
        assert 'Условия' in button.locator('..').get_attribute('title')
        button.click()
        page.wait_for_function('(id)=>actor.getFlag("koronus","combatData").gear[0].features.some(f=>f.id===id)',arg=feature['id'])
        page.evaluate('actor.flags=JSON.parse(JSON.stringify(actor.flags));openGear()')
        assert page.locator('[data-gear-feature="'+feature['id']+'"]').get_attribute('aria-pressed')=='true'
        page.locator('[data-gear-feature="'+feature['id']+'"]').click()
        page.wait_for_function('(id)=>!actor.getFlag("koronus","combatData").gear[0].features.some(f=>f.id===id)',arg=feature['id'])
    page.set_viewport_size({'width':823,'height':823})
    page.evaluate('openGear()')
    page.locator('.dialog-content').evaluate('(e)=>e.scrollTop=e.scrollHeight')
    assert page.locator('[data-custom-feature]').is_visible()
    assert page.locator('footer').evaluate('(e)=>e.getBoundingClientRect().bottom<=innerHeight')
    page.screenshot(path=str(out/'equipment-properties-small.png'))
    page.set_viewport_size({'width':1100,'height':1100})
    # Test the actual renderer for all 25 IDs with a Graphics API spy, no third-party art.
    result=page.evaluate('''async()=>{
      const {showEffect}=await import('../weapons/effects.mjs');let frames=0,destroyed=0,created=0;
      window.PIXI={Graphics:class{constructor(){created++}clear(){frames++}lineStyle(){}drawCircle(){}moveTo(){}lineTo(){}destroy(){destroyed++}}};
      window.canvas={ready:true,scene:{id:'s'},grid:{size:100},interface:{addChild(){}},tokens:{get:id=>({center:{x:id==='a'?50:500,y:100}})}};
      for(const p of [...catalog,...['visor','scanner','lowOxygen','environment','gravity','injection','medical','technical','fieldBlock','fieldPass','cyber','mech','hellEye'].map(id=>({id:'gear:'+id}))])showEffect({id:p.id,property:p.id,scene:'s',source:'a',target:'b'});
      await new Promise(r=>setTimeout(r,800));
      // Deduplication and disabled setting.
      showEffect({id:'blast',property:'blast',scene:'s',target:'b'});
      game.settings.get=()=>false;showEffect({id:'off',property:'blast',scene:'s',target:'b'});
      return {created,destroyed,frames};
    }''')
    expected=len(catalog)+13
    assert result['created']==expected and result['destroyed']==expected and result['frames']>=expected,result
    assert not errors,errors
    page.evaluate("game.settings.get=(_ns,key)=>key==='weaponAnimations'||key==='equipmentAnimations';openWeapon('sword')")
    page.locator('[data-property="power"]').click()
    page.locator('[data-property="tearing"]').click()
    page.screenshot(path=str(out/'weapon-properties.png'),full_page=True)
    browser.close()
    print(f'PASS: {len(catalog)} weapon + all equipment toggles, X parameters, persistence, exclusions, radius, scroll at 3 viewport sizes; {expected} FX lifecycle/dedup/off; no browser errors.')
