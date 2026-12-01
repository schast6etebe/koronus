"""Exercise the real character-sheet template and handlers with a simulated Foundry document."""
from pathlib import Path
import subprocess,time,urllib.request,json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];out=root.parent/'koronus-validation'/'0.23.0';out.mkdir(parents=True,exist_ok=True)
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
  assert page.locator('[data-gwcs-origin-key="legacy"]').count()==1
  assert page.evaluate('actor.system.experience.used')==4500
  select_row('homeWorld','Мир-фронтир');confirm('homeWorld')
  assert page.evaluate('actor.system.characteristics.strength.modifier')==5
  select_row('birthright','Изгой общества');branch('birthright','stormPath','Кочевник');branch('birthright','stat','t')
  page.evaluate('rollQueue.push(3)');page.locator('[data-origin-row="birthright"][data-storm-roll="madness"]').click()
  page.wait_for_function('actor.flags.koronus.stormRolls.birthright.madness.value===3')
  assert page.evaluate('actor.system.experience.used')==4500
  confirm('birthright');assert page.evaluate('actor.system.experience.used')==4800
  assert page.evaluate('actor.system.insanity')==3
  select_row('legacy','Гордые традиции');branch('legacy','stormPath','Победитель междоусобицы');branch('legacy','stat','int');confirm('legacy')
  assert page.evaluate('actor.system.experience.used')==5100
  assert page.evaluate('actor.system.characteristics.intelligence.modifier')==-2
  page.locator('[data-gwcs-origin-key="legacy"]').scroll_into_view_if_needed();page.screenshot(path=str(out/'origin-lineage.png'))
  page.locator('[data-origin-row="legacy"][data-action="gwOriginUndo"]').click()
  page.wait_for_function('actor.system.experience.used===4800')
  assert page.evaluate('actor.system.characteristics.intelligence.modifier')==-5
  select_row('legacy','Ведьмина кровь');branch('legacy','stormPath','Опасное решение');branch('legacy','discipline','telepathy')
  powers=page.locator('[data-origin-row="legacy"][data-origin-branch="power"] option').evaluate_all('(options)=>options.map(o=>o.value).filter(Boolean)')
  assert powers
  branch('legacy','power',powers[0]);confirm('legacy')
  page.wait_for_function("actor.items.some(i=>i.flags?.koronus?.originRow==='legacy')")
  assert page.evaluate('actor.system.psy.rating')==1
  assert 'астропаты и навигаторы' in page.locator('[data-gwcs-origin-key="legacy"]').inner_text()
  page.locator('[data-origin-row="legacy"][data-action="gwOriginUndo"]').click()
  page.wait_for_function('actor.system.psy.rating===0')
  assert not page.evaluate("actor.items.some(i=>i.flags?.koronus?.originRow==='legacy')")
  select_row('legacy','');assert page.evaluate('actor.system.experience.used')==4800
  select_row('homeWorld','Мир-крепость');branch('homeWorld','training','Лазерное');branch('homeWorld','trainingClass','Владение пистолетами')
  page.locator('[data-origin-row="homeWorld"][data-origin-branch="enemy"]').fill('Орки')
  page.locator('[data-origin-row="homeWorld"][data-origin-branch="enemy"]').press('Tab')
  page.wait_for_function("actor.flags.koronus.originSelections.homeWorld.enemy==='Орки'");confirm('homeWorld')
  assert page.evaluate("import('../talents/model.mjs').then(m=>m.talentEntries(actor).some(t=>t.name==='Владение пистолетами (Лазерное)'))")
  select_row('birthright','Выродок');branch('birthright','stormPath','Промышленный мутант');branch('birthright','stat','t');branch('birthright','mutation','yes')
  page.evaluate('rollQueue.push(80,8)');page.locator('[data-origin-row="birthright"][data-storm-roll="mutationRoll"]').click()
  page.wait_for_function("actor.flags.koronus.stormRolls.birthright.mutationRoll.name==='Прочная шкура'")
  confirm('birthright');assert page.evaluate('actor.system.experience.used')==4700
  assert page.evaluate("import('../origins/catalog.mjs').then(m=>m.originEffects(actor).mutationArmor)")==2
  assert page.evaluate("messages.some(m=>m.flavor?.includes('переброс по правилам'))")
  page.screenshot(path=str(out/'storm-home-and-mutation.png'),full_page=True)
  assert not errors,errors
  print(json.dumps({'lineage_optional':True,'xp_confirm_undo':True,'psychic_grant_and_removal':True,'fortress_class_choice':True,'mutation_limit_reroll':True,'page_errors':errors},ensure_ascii=False))
  browser.close()
finally:server.terminate()
