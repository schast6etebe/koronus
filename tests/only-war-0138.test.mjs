import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0},user:{name:'x',isGM:false,id:'p'},users:[]};globalThis.Hooks={once(){},on(){}};
const {applyOriginDerived}=await import('../origins/runtime.mjs');
const {xenosRolls}=await import('../origins/xenos.mjs');
const {owCheckOptions,owCheckEffects,OW_CHECK_RULES}=await import('../origins/only-war-checks.mjs');
const {OW_ROW_DATA,OW_REGIMENT_NOTES,owCompatibility}=await import('../origins/only-war-regiment.mjs');
function reg(home,drawback='Нет',confirmed=true){
  const a={system:explorer(),flags:{koronus:{originSelections:{career:{}},originConfirmed:confirmed?{career:'Штурмовик',owHome:home,owDrawback:drawback}:{career:'Штурмовик',owHome:'',owDrawback:''},stormRolls:{}}},items:[],getFlag(n,k){return this.flags[n]?.[k]}};
  a.system.bio.originPath.career.value='Штурмовик';a.system.bio.originPath.owHome={value:home};a.system.bio.originPath.owDrawback={value:drawback};a._source={system:structuredClone(a.system)};return a;}
const ids=(a,q)=>owCheckOptions(a,q).map(o=>o.id);
const sum=(a,q)=>owCheckEffects(a,q).reduce((n,e)=>n+e.value,0);
test('флажки родного мира: показываются только к подходящей проверке и только при подтверждённой строке',()=>{
  const a=reg('Агромир');
  assert.deepEqual(ids(a,{skill:'survival',stat:'per'}),['owFarm']);assert.deepEqual(ids(a,{skill:'scrutiny',stat:'per'}),['owVsDeceive']);assert.deepEqual(ids(a,{skill:'climb',stat:'s'}),[]);
  assert.equal(sum(a,{skill:'survival',stat:'per'}),0);assert.equal(sum(a,{skill:'survival',stat:'per',owFarm:true}),10);assert.equal(sum(a,{skill:'scrutiny',stat:'per',owVsDeceive:true}),-10);
  assert.deepEqual(ids(reg('Агромир','Нет',false),{skill:'survival',stat:'per'}),[]);
  const n=reg('Аристократия');assert.deepEqual(ids(n,{skill:'charm',stat:'fel'}),['owLowborn','owNobles']);assert.equal(sum(n,{skill:'charm',stat:'fel',owNobles:true}),10);assert.deepEqual(ids(n,{skill:'command',stat:'fel'}),[]);
});
test('шахтёры, постапокалипсис, пустота, кузницы и фронтир: значения по книгам',()=>{
  const m=reg('Шахтёрская колония');assert.equal(sum(m,{skill:'awareness',stat:'per',owUnderground:true}),10);assert.equal(sum(m,{skill:'navigation',speciality:'surface',stat:'int',owUnderground:true}),10);assert.equal(sum(m,{stat:'per',owBrightLight:true}),-10);assert.ok(!ids(m,{skill:'navigation',speciality:'stellar',stat:'int'}).includes('owUnderground'));
  assert.equal(sum(reg('Постапокалиптический мир'),{skill:'techUse',stat:'int',owLowTechRepair:true}),10);
  assert.equal(sum(reg('Пустота'),{skill:'charm',stat:'fel',owNonVoid:true}),-10);
  assert.equal(sum(reg('Мир-кузница'),{skill:'charm',stat:'fel',owOutsiders:true}),-10);assert.equal(sum(reg('Миры-Станки'),{skill:'deceive',stat:'fel',owOutsiders:true}),-10);
  assert.equal(sum(reg('Мир-фронтир'),{skill:'command',stat:'fel',owUnfamiliarSuperior:true}),-20);
  assert.equal(sum(reg('Мир смерти'),{skill:'charm',stat:'fel',owDeathFormal:true}),-10);
});
test('недостатки полка: штрафы к Товариществу, «Командованию» и Силе воли',()=>{
  assert.equal(sum(reg('Имперский мир','Недостойные доверия'),{stat:'fel',owBadRep:true}),-10);
  assert.equal(sum(reg('Имперский мир','Приговоренные'),{stat:'fel',owNoRedemption:true}),-20);
  assert.equal(sum(reg('Имперский мир','Неумелое командование'),{skill:'command',stat:'fel',owFoolsCommand:true}),-10);
  assert.equal(sum(reg('Имперский мир','Культ рыцарства'),{skill:'scrutiny',stat:'per',owHonor:true}),-10);
  assert.equal(sum(reg('Имперский мир','Вольнодумцы'),{skill:'charm',stat:'fel',owEcclesiarchy:true}),-10);
  const c=reg('Имперский мир','Призывники');assert.equal(sum(c,{stat:'wp'}),-10,'Сила воли: без вопроса');assert.equal(sum(c,{skill:'command',stat:'fel',owConscripts:true}),-10);assert.ok(ids(c,{skill:'command',stat:'fel'}).includes('owConscripts'));
  assert.equal(sum(reg('Имперский мир','Нет'),{stat:'wp'}),0);
});
test('штрафы без вопроса: запретное знание и «Сторонящиеся машинных духов» — только если умение не изучено',()=>{
  assert.equal(sum(reg('Имперский мир'),{skill:'forbiddenLore',stat:'int'}),-5);assert.equal(sum(reg('Мир-храм'),{skill:'forbiddenLore',stat:'int'}),-10);
  const w=reg('Дикий мир');assert.equal(sum(w,{skill:'techUse',stat:'int'}),-10);assert.equal(sum(w,{skill:'medicae',stat:'int'}),-10);assert.equal(sum(w,{skill:'commonLore',speciality:'tech',stat:'int'}),-10);assert.equal(sum(w,{skill:'commonLore',speciality:'war',stat:'int'}),0);
  w.system.skills.techUse.advance=10;assert.equal(sum(w,{skill:'techUse',stat:'int'}),0);assert.equal(sum(reg('Феодальный мир'),{skill:'medicae',stat:'int'}),-10);assert.equal(sum(reg('Агромир'),{skill:'techUse',stat:'int'}),0);
});
test('каждый флажок описан одним правилом и привязан к существующему значению строки',()=>{
  for(const r of OW_CHECK_RULES){assert.ok(OW_ROW_DATA[r.row]?.[r.name],`${r.row}/${r.name}`);assert.ok(r.label&&Number.isInteger(r.value)&&typeof r.when==='function');}
});
test('стартовое безумие: «Постапокалиптический мир» 1к5 и «Потерянная родина» 2к10 бросаются на листе',()=>{
  const p=reg('Постапокалиптический мир');const r=xenosRolls(p,'owHome');assert.equal(r.length,1);assert.equal(r[0].formula,'1d5');assert.ok(!r[0].ready);
  p.flags.koronus.stormRolls={owHome:{owPostApoInsanity:{value:4,formula:'1d5'}}};assert.ok(xenosRolls(p,'owHome')[0].ready);p.system=structuredClone(p._source.system);applyOriginDerived(p);assert.equal(p.system.insanity,4);
  const l=reg('Имперский мир','Потерянная родина');const r2=xenosRolls(l,'owDrawback');assert.equal(r2[0].formula,'2d10');
  l.flags.koronus.stormRolls={owDrawback:{owLostHomeInsanity:{value:17,formula:'2d10'}}};l.system=structuredClone(l._source.system);applyOriginDerived(l);assert.equal(l.system.insanity,17);
  l.flags.koronus.stormRolls={owDrawback:{owLostHomeInsanity:{value:21,formula:'2d10'}}};l.system=structuredClone(l._source.system);applyOriginDerived(l);assert.equal(l.system.insanity,0,'значение вне 2–20 отбрасывается');
  assert.deepEqual(xenosRolls(reg('Агромир'),'owHome'),[]);
});
test('данные полка: недостающие начальные таланты и ограничение ненависти мира-храма',()=>{
  const pick=(row,name,id='talent')=>OW_ROW_DATA[row][name].choices.find(c=>c.id===id)?.options.map(o=>o[0]);
  assert.deepEqual(pick('owHome','Дикий мир'),['Засада','Неистовство']);assert.deepEqual(pick('owHome','Мир-кузница'),['Ритуал освобождения','Оружейник']);assert.deepEqual(pick('owHome','Феодальный мир'),['Поединщик','Плечом к плечу']);
  assert.deepEqual(pick('owHome','Шахтёрская колония'),['Обострённые чувства (Слух)','Сопротивляемость (Жара)','Сопротивляемость (Холод)','Сопротивляемость (Токсины)']);
  assert.deepEqual(pick('owHome','Постапокалиптический мир'),['Сопротивляемость (Холод)','Сопротивляемость (Радиация)','Сопротивляемость (Страх)']);
  assert.deepEqual(pick('owHome','Мир-храм','hatred'),['Еретики','Мутанты','Псайкеры']);
});
test('ограничение «Недолюди» и «Миры-Станки» на сочетание родного мира и специальности',()=>{
  assert.match(owCompatibility('Мир ратлингов','Комиссар'),/приписанными специалистами/);assert.match(owCompatibility('Огринский мир','Техножрец-машиновед'),/гвардейские/);
  assert.match(owCompatibility('Миры-Станки','Комиссар'),/Миры-Станки/);assert.equal(owCompatibility('Миры-Станки','Техножрец-машиновед'),null);
  assert.equal(owCompatibility('Агромир','Комиссар'),null);assert.equal(owCompatibility('Мир ратлингов',''),null);
});
test('описания особенностей: полный книжный текст со ссылкой на страницу и отметкой об автоматизации',()=>{
  const names=new Set();for(const rows of Object.values(OW_ROW_DATA))for(const d of Object.values(rows))for(const f of d.features||[])names.add(f);
  for(const f of names){const t=OW_REGIMENT_NOTES[f];assert.ok(t&&t.length>60,`нет описания «${f}»`);assert.match(t,/^(Only War|«Молот»|«Щит»)[^.]*стр\./,f);}
  assert.ok(!OW_REGIMENT_NOTES['Только Станки']&&OW_REGIMENT_NOTES['Солдаты Омниссии']);assert.ok(OW_ROW_DATA.owHome['Мир-храм'].features.includes('Язык церкви'));assert.ok(OW_ROW_DATA.owTraining['Застрельщики'].features.includes('Застрельщики'));
  assert.match(OW_REGIMENT_NOTES['Негодяи и отбросы'],/15 очков/);assert.match(OW_REGIMENT_NOTES['Недобровольцы'],/−10 на все тесты Силы воли/);assert.match(OW_REGIMENT_NOTES['Без надежды на искупление'],/−20 на все тесты снабжения/);
  assert.ok(!/Обесчещенные Этот полк|«Дайте мне пушку|Предатели Печальная/.test(Object.values(OW_REGIMENT_NOTES).join('\n')),'текст соседних недостатков не должен попасть в описание');
  for(const [k,t] of Object.entries(OW_REGIMENT_NOTES))assert.ok(!/[а-яё][А-ЯЁ][а-яё]/.test(t),`склеенные слова в «${k}»`);
});
