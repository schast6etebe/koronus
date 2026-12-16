import test from 'node:test';
import assert from 'node:assert/strict';
import {formatDate,imperialCode,upsertChronicle,chroniclesView,setNow,advanceNow,nowOf} from '../scripts/calendar.mjs';
import {heroesView,saveHero,addDeed,toggleNpcHero,HERO_STYLES} from '../scripts/heroes-tab.mjs';
import {saveRoles} from '../scripts/roles.mjs';
import {worldSvg,randomWorldName} from '../scripts/worlds.mjs';

test('имперская датировка и календари фракций', ()=>{
  assert.equal(imperialCode({y:41014,d:250,c:0}),'0 250 014.M41');
  assert.equal(formatDate({y:41014,d:250},'rogue-trader').main,'41 014 г.');
  assert.match(formatDate({y:41014,d:300},'orks').main,/Пора драки, 14-я большая драка/);
  assert.match(formatDate({y:41014,d:1},'chaos').main,/10015-й год Долгой войны/);
  assert.match(formatDate({y:41014,d:800},'chaos').sub,/Слаанеш/);
  assert.match(formatDate({y:41014,d:40},'mechanicus').sub,/цикл Омниссии 2/);
});

test('хроники: прошлое и грядущее относительно даты кампании, правка записи', ()=>{
  const data={factionType:'rogue-trader',chronicles:[{id:'old',text:'Старая запись без даты',author:'ГМ',at:'вчера'}]};
  setNow(data,{y:41014,d:100});
  const past=upsertChronicle(data,{title:'Высадка',text:'Высадились на Дамар',date:{y:41014,d:50}});
  const plan=upsertChronicle(data,{title:'Штурм',text:'Взять улей',kind:'plan',date:{y:41014,d:300}});
  let v=chroniclesView(data);assert.deepEqual(v.future.map(e=>e.id),[plan.id]);assert.equal(v.past[0].id,past.id);assert.equal(v.past.at(-1).id,'old');
  advanceNow(data,250);v=chroniclesView(data);assert.equal(v.future.length,0);
  upsertChronicle(data,{id:past.id,text:'Изменено',date:{y:41013,d:999}});assert.equal(data.chronicles.find(e=>e.id===past.id).text,'Изменено');
  advanceNow(data,700);assert.equal(nowOf(data).y,41015);
  assert.throws(()=>upsertChronicle(data,{text:''}),/пустой/);
});

test('герои: стиль, деяния с датой, должности и командование', ()=>{
  const data={factionType:'rogue-trader',calendarNow:{y:41014,d:5}};
  saveHero(data,'a:p1',{style:'diplomat',title:'Серебряный язык',motto:'Слово острее клинка'});
  addDeed(data,'a:p1',{text:'Заключил мир с крутами'});
  saveRoles(data,{'ship:captain':'a:p1'});
  const [h]=heroesView(data,[{key:'a:p1',name:'Илона',player:'Игрок',system:{characteristics:{fellowship:{base:50,advance:5,modifier:0},willpower:{base:40,advance:0,modifier:0}}}}],
    {armies:[{name:'Первая',commanderActorId:'p1',scene:'Дамар'}],fleets:[],mapHeroes:[{actorId:'p1',role:'Дипломат',wounded:false}]});
  assert.equal(h.styleLabel,'Дипломат');assert.equal(h.deeds[0].dateText.main,'41 014 г.');
  assert.ok(h.duties.some(d=>d.text==='Лорд-капитан'));assert.ok(h.duties.some(d=>d.text.includes('Первая')));
  assert.ok(h.stats.find(s=>s.short==='ОБ')?.top,'0.117.0: все характеристики, сильнейшая помечена');
  saveHero(data,'n:x',{style:'custom',customStyle:'Кулинар'});
  assert.equal(heroesView(data,[{key:'n:x',name:'Повар',npc:true}])[0].styleLabel,'Кулинар');
  assert.equal(toggleNpcHero(data,'n:x'),true);assert.equal(toggleNpcHero(data,'n:x'),false);
  assert.ok(HERO_STYLES.length>=12);
});

test('миры: понятные силуэты классов и случайные названия', ()=>{
  const hive=worldSvg({id:'h',name:'x',cls:'hive'});assert.ok(hive.includes('gwd-holo-surface')&&hive.includes('>УЛ<'));assert.notEqual(hive,worldSvg({id:'h',name:'x',cls:'fortress'}));
  assert.ok(worldSvg({id:'h',name:'x',cls:'forge'}).includes('>КЗ<'));
  assert.match(randomWorldName(()=>0),/^Дамар Прайм$/);
});

test('стили героев: 3 навыка, шаблоны создаются и удаляются, стартовые — нет; блокировки стиля',async()=>{
  const HT=await import('../scripts/heroes-tab.mjs');
  assert.deepEqual(HT.styleSkills('commander'),['Воодушевить','Устрашение','Выносливость марша']);
  for(const s of HT.HERO_STYLES)assert.equal(HT.styleSkills(s.key).length,3,s.key);
  const d={};
  assert.throws(()=>HT.addStyleTemplate(d,{name:'Х',skills:['scout','scout','terror']}),/3 разных/);
  assert.throws(()=>HT.addStyleTemplate(d,{name:'Х',skills:['vision','mp','terror']}),/не больше одного/);
  assert.throws(()=>HT.addStyleTemplate(d,{name:'Х',skills:['whisper','scout','terror']}),/Неизвестный/);
  const t=HT.addStyleTemplate(d,{name:'Пиромант',skills:['psystrike','terror','vision']});
  assert.deepEqual(HT.styleSkills('tpl:'+t.id,d),['Психический удар','Устрашение','Зоркий глаз']);
  HT.saveHero(d,'a:x',{style:'tpl:'+t.id});assert.equal(d.heroes['a:x'].style,'tpl:'+t.id);
  assert.throws(()=>HT.saveHero(d,'a:x',{style:'commander'}),/только ведущий/);
  HT.saveHero(d,'a:x',{style:'commander'},{isGM:true});assert.equal(d.heroes['a:x'].style,'commander');
  assert.throws(()=>HT.saveHero(d,'a:r',{style:'commander'},{relationHero:true}),/Герой связей/);
  assert.throws(()=>HT.removeStyleTemplate(d,'commander'),/стартовые/);HT.removeStyleTemplate(d,t.id);assert.equal(d.styleTemplates.length,0);
  const {rollNpcHero}=await import('../scripts/npc-hero-gen.mjs');const g=rollNpcHero('tpl',{actions:['psystrike','terror']});assert.ok(g.skills.psyniscience&&g.skills.intimidate);
});
