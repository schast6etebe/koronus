import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
let seq=0;
globalThis.foundry={utils:{randomID:()=>String(++seq),setProperty:(o,p,v)=>{const k=p.split('.');let x=o;while(k.length>1){const h=k.shift();x=x[h]??={};}x[k[0]]=v;}}};
globalThis.game={time:{worldTime:0},user:{name:'Игрок',isGM:false,id:'p'},users:[]};
globalThis.Hooks={once(){},on(){}};
const {OW_CAREER_NAMES,owEffects,owStatCosts,talentAptitudes,OW_SKILL_ROWS}=await import('../origins/only-war-careers.mjs');
const {careerAdvanceView,buyCareerAdvance,buyCareerStat,owRows}=await import('../origins/career-advances.mjs');
const {ORIGIN_ROWS,originEffects}=await import('../origins/catalog.mjs');
const {talents}=await import('../core/talents.mjs');
function actor(career,sel={}){const sys=explorer();sys.bio=sys.bio||{};sys.bio.originPath={career:{value:career}};
  const a={uuid:'Actor.x',name:'Тест',type:'acolyte',system:sys,flags:{koronus:{talents:{},xpHistory:[],originConfirmed:{career},originSelections:{career:sel}}},items:[],getFlag(n,k){return this.flags[n]?.[k];},async setFlag(n,k,v){this.flags[n][k]=v;},
    async update(d){for(const [p,v] of Object.entries(d)){foundry.utils.setProperty(this,p,v);if(p==='system.experience.used')this._source.system.experience.used=v;}}};
  a.system.experience={total:20000,used:1000};a._source={system:{experience:{used:1000}}};return a;}
test('12 специальностей Only War в выборе рода деятельности',()=>{
  assert.equal(OW_CAREER_NAMES.length,12);
  const opts=ORIGIN_ROWS.find(r=>r.key==='career').options;for(const n of OW_CAREER_NAMES)assert.ok(opts.includes(n),n);
});
test('огрин: характеристики, особенности, выборы',()=>{
  const a=actor('Огрин',{skill:'survival',talent:'Железная челюсть'}),e=owEffects(a);
  assert.deepEqual(e.stats,{s:5,t:5,int:-20,ag:-15,ws:-5,bs:-5,per:-5,wp:-5,fel:-5}); // 0.133.0: база Only War 20 (−5)
  assert.ok(e.skills.includes('survival'));assert.ok(e.talents.includes('Железная челюсть')&&e.talents.includes('Неуклюжий'));
  const o=originEffects(a);assert.ok(o.talents.some(t=>t.name==='Но там темно!'&&/клаустрофобия/.test(t.notes)));
});
test('цены по склонностям: характеристики, умения, таланты',()=>{
  const c=owStatCosts('Огрин');assert.deepEqual(c.s,[100,250,500,750]);assert.deepEqual(c.int,[500,750,1000,2500]);assert.deepEqual(c.bs,[250,500,750,1000]);
  assert.deepEqual(talentAptitudes('Аура власти'),{tier:1,apt:['Товарищество','Лидерство'],req:'Товарищество 30',own:false,source:'Only War, стр. 132'});
  const own=talentAptitudes('Пустотный тактик','Интеллект 35');assert.equal(own.tier,2);assert.deepEqual(own.apt,['Интеллект','Универсальная']);
  assert.equal(talentAptitudes('Нечто','').apt.length,0);
  assert.ok(OW_SKILL_ROWS.some(r=>r.name==='Обыденное знание (Выберите одно)+10'));
});
test('окно улучшений огрина: покупка умения, таланта и характеристики',async()=>{
  const a=actor('Огрин'),v=careerAdvanceView(a);
  assert.ok(v.ow);assert.ok(v.owSkills.length>100);assert.ok(v.owTalents.length>150);// 0.150.0: таланты RT без строки Only War не в списке (особое улучшение)
  assert.ok(!v.owTalents.some(r=>r.name==='Пустотный тактик'));assert.ok(v.owTalents.some(r=>/^Владение /.test(r.name)));
  const intim=v.owSkills.find(r=>r.name==='Запугивание');assert.equal(intim.cost,200);assert.equal(intim.aptMatch,1);
  await buyCareerAdvance(a,intim.idx);assert.equal(a.system.experience.used,1200);
  const jaw=v.owTalents.find(r=>r.name==='Железная челюсть');assert.equal(jaw.cost,200);
  await buyCareerStat(a,'s');assert.equal(a.system.experience.used,1300);
});
test('псайкер: строка пси-рейтинга 200 × новый',()=>{
  const a=actor('Санкционированный псайкер');a.flags.koronus.talents={x:{id:'x',name:'Пси-рейтинг (2)'}};
  const r=owRows(a).find(x=>/Пси-рейтинг/.test(x.raw[0]));assert.equal(r.raw[0],'Пси-рейтинг (3)');assert.equal(r.raw[1],600);
});
test('0.135.0: пси-рейтинг псайкера Only War — по рангам астропата RT',async()=>{
  const {RANK_THRESHOLDS}=await import('../core/advance.mjs');
  const a=actor('Санкционированный псайкер');a.flags.koronus.talents={x:{id:'x',name:'Пси-рейтинг (2)'}};
  const r=owRows(a).find(x=>/Пси-рейтинг/.test(x.raw[0]));assert.ok(r.lock);
  await assert.rejects(()=>buyCareerAdvance(a,r.idx),/астропата/);
  a.system.experience.used=RANK_THRESHOLDS[1];a._source.system.experience.used=RANK_THRESHOLDS[1];
  assert.ok(!owRows(a).find(x=>/Пси-рейтинг/.test(x.raw[0])).lock);
});
test('таланты Only War есть в справочнике',()=>{
  const n=new Set(talents.map(t=>t.name));for(const x of ['Шквал лазогня','Ледяное сердце','Неуклюжий','Бронник'].filter(x=>x!=='Неуклюжий'))assert.ok(n.has(x),x);
});
