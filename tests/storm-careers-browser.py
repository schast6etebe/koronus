"""Exercise the real character-sheet template and handlers with a simulated Foundry document."""
from pathlib import Path
import subprocess,time,urllib.request,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root.parent/'koronus-validation'/'0.25.0';out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen(['python3','-m','http.server','8766','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 for _ in range(100):
  try:urllib.request.urlopen('http://127.0.0.1:8766/',timeout=1);break
  except OSError:time.sleep(.05)
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':1440,'height':1100});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script(Path('/tmp/koronus-testtools/node_modules/handlebars/dist/handlebars.js').read_text())
  page.goto('http://127.0.0.1:8766/tests/inventory-ui.html');page.wait_for_function('window.ready===true')
  page.evaluate('''async()=>{
   const {applyOriginDerived}=await import('../origins/runtime.mjs'),{talentRank}=await import('../talents/model.mjs');
   actor._source={system:structuredClone(actor.system)};actor._source.system.experience.total=6000;
   const patch=(obj,data)=>{for(const [path,value] of Object.entries(data)){const keys=path.split('.'),last=keys.pop();let at=obj;for(const key of keys)at=at[key]??={};at[last]=structuredClone(value)}};
   window.refreshStorm=async()=>{const ctx=await sheet._prepareContext({});document.querySelector('#sheet').innerHTML=window.template(ctx);await sheet._onRender(ctx,{})};
   actor.update=async data=>{for(const [key,value] of Object.entries(data)){if(key.startsWith('system.'))patch(actor._source,{[key]:value});else patch(actor,{[key]:value})}actor.system=structuredClone(actor._source.system);applyOriginDerived(actor);actor.system.psy.rating=Math.max(actor._source.system.psy.rating,talentRank(actor,'Пси-рейтинг'));await refreshStorm()};
   actor.setFlag=async(ns,key,value)=>actor.update({['flags.'+ns+'.'+key]:value});
   const oldDelete=actor.deleteEmbeddedDocuments.bind(actor);actor.deleteEmbeddedDocuments=async(type,ids)=>{if(type!=='Item')return oldDelete(type,ids);for(let i=actor.items.length-1;i>=0;i--)if(ids.includes(actor.items[i].id))actor.items.splice(i,1);await refreshStorm()};
   sheet.activeTab='journal';await actor.update({});
  }''')
  def select_row(row,name):
   page.locator(f'[data-gwcs-origin-key="{row}"] [data-gwcs-origin-select]').select_option(name)
   page.wait_for_function('(a)=>actor.system.bio.originPath[a[0]].value===a[1]',arg=[row,name])
   if row=='homeWorld':
    page.evaluate('rollQueue.push(8)');page.locator('[data-origin-roll="fate"]').click();page.wait_for_function('actor.flags.koronus.originFateDie===8')
  def branch(row,key,value):
   page.locator(f'[data-origin-row="{row}"][data-origin-branch="{key}"]').select_option(value)
   page.wait_for_function('(a)=>actor.flags.koronus.originSelections[a[0]][a[1]]===a[2]',arg=[row,key,value])
  def confirm(row):
   page.locator(f'[data-origin-row="{row}"][data-action="gwOriginConfirm"]').click()
   
   try:page.wait_for_function('(row)=>actor.flags.koronus.originConfirmed[row]===actor.system.bio.originPath[row].value',arg=row,timeout=5000)
   except Exception:
    print('DEBUG',page.evaluate('({warnings,flags:actor.flags,body:actor.system.bio,source:actor._source.system.bio})'),errors);raise
  select_row('career','Круут-наёмник');branch('career','kindred','Гибриды зеленокожих')
  page.evaluate('rollQueue.push(6)');page.locator('[data-origin-roll="fate"]').click();page.wait_for_function('actor.flags.koronus.originFateDie===6')
  page.locator('[data-action="gwOriginApplyFate"]').click();page.wait_for_function("actor.flags.koronus.originConfirmed.career==='Круут-наёмник'")
  assert page.evaluate('actor.system.fate.max')==3
  page.locator('[data-gwcs-origin-die]').fill('4');page.locator('[data-action="gwOriginDie"]').click();page.wait_for_function('actor.flags.koronus.originWoundsDie===4')
  assert page.evaluate("actor.flags.koronus.combatData.armorItems.some(i=>i.profileId==='krootHide')")
  assert page.evaluate("actor.flags.koronus.combatData.weapons.some(w=>w.bookTemplate==='Круутский клюв')")
  page.locator('[data-origin-row="career"][data-action="gwOriginUndo"]').click();page.wait_for_function("actor.flags.koronus.originConfirmed.career===''")
  assert not page.evaluate("actor.flags.koronus.combatData.weapons.some(w=>w.originRow==='career')")
  select_row('career','Орксар');branch('career','clan','Кровавые топоры');branch('career','oddboy','Мек');branch('career','clanSkill','concealment');branch('career','clanStat','ag');branch('career','gun','slugga');branch('career','blade','big');branch('career','trophy','skull')
  page.evaluate('rollQueue.push(4)');page.locator('[data-origin-row="career"][data-storm-roll="teeth"]').click();page.wait_for_function('actor.flags.koronus.stormRolls.career.teeth.value===4')
  page.evaluate('rollQueue.push(3)');page.locator('[data-origin-roll="fate"]').click();page.wait_for_function('actor.flags.koronus.originFateDie===3');confirm('career')
  assert page.evaluate('actor.system.fate.max')==1
  assert page.evaluate("actor.flags.koronus.combatData.weapons.some(w=>w.bookTemplate==='Орочье пуляло'&&w.quality==='good')")
  assert page.evaluate("actor.flags.koronus.combatData.gear.filter(g=>g.name==='Орочьи зубы (валюта)').length")==4
  page.locator('[data-gwcs-origin-key="career"]').scroll_into_view_if_needed();page.screenshot(path=str(out/'xenos-career.png'),full_page=True)
  select_row('career','Великий астропат');branch('career','sidearm','las');branch('career','blade','mono');branch('career','telepathy1','none');branch('career','telepathy2','none');confirm('career')
  select_row('legacy','Ведьмина кровь');branch('legacy','stormPath','Неоспоримая чистота');confirm('legacy')
  guide=page.locator('.gwcs-legacy-psy-guide');assert guide.locator('li').count()==3
  assert 'Запись без автоматического эффекта' in guide.inner_text()
  guide.scroll_into_view_if_needed();page.screenshot(path=str(out/'psychic-legacy-guide.png'),full_page=True)
  page.evaluate("async()=>{const {openWeaponCatalog}=await import('../weapons/catalog-ui.mjs');await openWeaponCatalog(actor,()=>{})}")
  assert page.locator('[data-book-weapon]').count()==201
  assert page.locator('.kor-weapon-catalog-list button').first.inner_text().startswith('Создать оружие вручную')
  page.locator('[data-book-search]').fill('Кловис');assert page.locator('[data-book-weapon]:visible').count()==1
  page.locator('[data-book-weapon]:visible').click();page.wait_for_function("actor.flags.koronus.combatData.weapons.some(w=>w.bookTemplate==='Плазмомёт «Кловис Mk IV»')")
  assert page.evaluate("actor.flags.koronus.combatData.weapons.find(w=>w.bookTemplate==='Плазмомёт «Кловис Mk IV»').shots.auto")==5
  assert not errors,errors
  print(json.dumps({'kroot_confirm_fate_kit_undo':True,'ork_clan_choices_teeth_kit':True,'psychic_legacy_steps':True,'weapon_catalog_search_add':True,'page_errors':errors},ensure_ascii=False))
  browser.close()
finally:server.terminate()
