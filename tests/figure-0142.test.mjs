import test from 'node:test';
import assert from 'node:assert/strict';
import {PATHS,ZONE_IDS,mirrorPath,armorVisual} from '../defenses/figure-shapes.mjs';
import {activeHits,hitSeverity,figureModel,figureChips} from '../defenses/figure-model.mjs';
import {FIGURE_STYLES,renderFigure,figureStyle,DEFAULT_FIGURE_STYLE} from '../defenses/figure-styles.mjs';
import {armorFigure,healthFigure,statusFigure} from '../defenses/armor.mjs';
import {figureWithMarks} from '../defenses/effect-marks.mjs';

const NAMES={head:'Голова',body:'Туловище',rightArm:'Правая рука',leftArm:'Левая рука',rightLeg:'Правая нога',leftLeg:'Левая нога'};
const zones=[['head',1],['body',4],['rightArm',2],['leftArm',2],['rightLeg',3],['leftLeg',0]].map(([id,rating])=>({id,name:NAMES[id],rating}));
const base={zones,toughnessBonus:3,field:{active:true,carried:true,rating:30},wounds:{value:6,max:14},
  history:[{zone:'head',loss:1},{zone:'body',loss:3},{zone:'leftArm',loss:4}],conditions:['burning','stunned'],bleeding:true,fatigue:2,
  fear:[{mode:'panic'},{mode:'mania',recovered:true}],
  weapons:[{name:'Болтер',kind:'ranged',equipped:true,carried:true,heldHand:'rightArm',ammo:18,ammoMax:30},{name:'Меч',kind:'melee',equipped:true,carried:true,heldHand:'leftArm'}]};

/** Грубая проверка разметки: теги парные, id не повторяются, все ссылки url(#…) ведут к существующему id. */
function checkMarkup(svg){
  const stack=[];
  for(const m of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:"[^"]*"|[^>"])*?)(\/?)>/g)){
    const [,close,name,,self]=m;
    if(self)continue;
    if(close){assert.equal(stack.pop(),name,`лишний закрывающий тег </${name}>`);}else stack.push(name);
  }
  assert.deepEqual(stack,[],'незакрытые теги');
  const ids=[...svg.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,'повторяются id');
  for(const m of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.includes(m[1]),`нет id ${m[1]}`);
}

test('силуэт: шесть зон, правые части зеркальны левым', () => {
  assert.deepEqual(Object.keys(PATHS).sort(),[...ZONE_IDS].sort());
  assert.equal(mirrorPath('M10 20 L30 40 C1 2 3 4 5 6Z'),'M190 20 L170 40 C199 2 197 4 195 6Z');
  assert.equal(mirrorPath('M79 238 H95 V250 Q1 2 3 4'),'M121 238 H105 V250 Q199 2 197 4');
  for(const d of Object.values(PATHS))assert.ok(!/NaN|undefined/.test(d),d);
  for(const style of FIGURE_STYLES)assert.ok(!/NaN|undefined/.test(style.render(figureModel(base))),style.id);
  assert.equal(mirrorPath(mirrorPath(PATHS.leftArm)),PATHS.leftArm);
  assert.equal(armorVisual(4).level,2);
});

test('активные раны: берутся самые свежие, пока не покрыт недостаток ран', () => {
  const history=[{zone:'head',loss:5},{zone:'body',loss:3},{zone:'leftArm',loss:4}];
  assert.deepEqual(activeHits(history,0),[]);
  assert.deepEqual(activeHits(history,4),[{zone:'leftArm',loss:4,type:'',time:0}]);
  const six=activeHits(history,6);
  assert.deepEqual(six.map(h=>[h.zone,h.loss]),[['body',2],['leftArm',4]]);
  assert.deepEqual(activeHits([{zone:'nowhere',loss:3},{zone:'head',loss:0}],5),[]);
  assert.equal(hitSeverity(0,14),0);assert.equal(hitSeverity(1,14),1);assert.equal(hitSeverity(2,14),2);assert.equal(hitSeverity(5,14),3);
});

test('модель: броня и раны по зонам, состояния, поле и руки', () => {
  const m=figureModel(base);
  assert.equal(m.zones.body.total,7);assert.equal(m.zones.leftLeg.total,3);assert.equal(m.zones.head.rating,1);
  // не хватает 8 ран: левая рука 4, туловище 3, голова 1
  assert.equal(m.zones.leftArm.hit.loss,4);assert.equal(m.zones.body.hit.loss,3);assert.equal(m.zones.head.hit.loss,1);assert.equal(m.totalHitLoss,8);
  assert.equal(m.health.percent,43);assert.equal(m.health.tone,'warn');
  assert.equal(m.field.state,'on');assert.equal(m.field.label,'АКТИВНО · 30');
  const ids=m.states.map(s=>s.id);
  for(const id of ['burning','stunned','bleeding','fatigue','fear-panic','field'])assert.ok(ids.includes(id),id);
  assert.ok(!ids.includes('fear-mania'),'пережитый страх не показывается');
  assert.equal(m.hands.rightArm.name,'Болтер');assert.equal(m.hands.rightArm.ammo,'18/30');assert.equal(m.hands.leftArm.kind,'melee');
});

test('модель: поле, смерть, пустые руки и без данных', () => {
  assert.equal(figureModel({...base,field:{active:true,carried:true,overloaded:true,rating:30}}).field.state,'overload');
  assert.equal(figureModel({...base,field:{active:false,carried:true,rating:30}}).field.label,'ВЫКЛЮЧЕНО');
  assert.equal(figureModel({...base,field:{}}).field.label,'НЕТ ПОЛЯ');
  const dead=figureModel({...base,conditions:['dead'],wounds:{value:0,max:14}});
  assert.equal(dead.health.tone,'dead');assert.equal(dead.flags.dead,true);
  const empty=figureModel({zones});
  assert.equal(empty.health.percent,null);assert.deepEqual(empty.hands,{rightArm:null,leftArm:null});assert.equal(empty.totalHitLoss,0);
  // оружие без указанной руки занимает свободные руки по порядку
  const two=figureModel({zones,weapons:[{name:'А',equipped:true},{name:'Б',equipped:true},{name:'В',equipped:true}]});
  assert.equal(two.hands.rightArm.name,'А');assert.equal(two.hands.leftArm.name,'Б');
  // не в руках — не показывается
  assert.equal(figureModel({zones,weapons:[{name:'А',equipped:false}]}).hands.rightArm,null);
});

test('все стили: корректная разметка, шесть подписей зон и общие данные', () => {
  assert.deepEqual(FIGURE_STYLES.map(s=>s.id),['bastion','plates','cogitator','scan','atlas','blocks','dossier']);
  const m=figureModel(base);
  for(const style of FIGURE_STYLES){
    const svg=style.render(m);
    checkMarkup(svg);
    assert.ok(/^<svg [^>]*class="gwcs-protection-figure/.test(svg),style.id);
    assert.equal((svg.match(/<title>/g)||[]).length,6,`${style.id}: подписи зон`);
    assert.match(svg,/Туловище: БВ 3 \+ броня 4 = 7 · потеряно ран: 3/,style.id);
    if(style.id!=='bastion'){assert.match(svg,/ПОЛЕ: АКТИВНО · 30|Поле: активно · 30/,style.id);
    assert.match(svg,/РАНЫ 6\/14/,style.id);}
    assert.ok(style.hint&&style.name);
  }
});

test('состояния рисуются на фигурке, а у цельного персонажа их нет', () => {
  const full=renderFigure('plates',figureModel(base)),clean=renderFigure('plates',figureModel({zones,toughnessBonus:3,wounds:{value:14,max:14}}));
  for(const cls of ['kor-fx-fire','kor-fx-blood','kor-fx-stun','kor-wound-badge'])assert.ok(full.includes(cls),cls);
  for(const cls of ['kor-fx','kor-wound'])assert.ok(!clean.includes(cls),cls);
  assert.ok(renderFigure('plates',figureModel({...base,conditions:['dead']})).includes('kor-fx-dead'));
  assert.ok(renderFigure('plates',figureModel({...base,conditions:['unconscious','blind','restrained']})).includes('kor-fx-sleep'));
  assert.ok(renderFigure('scan',figureModel({...base,conditions:['dead']})).includes('M24 268 H176'));
});

test('старые функции фигурки работают на новом силуэте', () => {
  const svg=statusFigure(zones,[1,4,7],3,{active:true,carried:true,rating:20},100);
  checkMarkup(svg);assert.equal((svg.match(/<title>/g)||[]).length,6);
  const armor=armorFigure(zones,[1,4,7],true,3);
  assert.equal((armor.match(/data-action="gwArmorEdit"/g)||[]).length,6);
  const hit=healthFigure(50,[{zone:'head',loss:2}]);
  assert.equal((hit.match(/data-hit-zone=/g)||[]).length,6);
  assert.ok(hit.includes(PATHS.head));
});

test('неизвестный стиль заменяется основным; значки снаряжения можно отключить', () => {
  assert.equal(figureStyle('нет такого').id,DEFAULT_FIGURE_STYLE);
  const same=svg=>svg.replace(/kf\d+-/g,'kf-');
  assert.equal(same(renderFigure('нет такого',figureModel(base))),same(renderFigure(DEFAULT_FIGURE_STYLE,figureModel(base))));
});

test('под фигуркой: руки и значки состояний', () => {
  const html=figureChips(figureModel(base));
  assert.match(html,/Болтер<\/span><em>18\/30<\/em>/);assert.match(html,/Меч/);
  assert.match(html,/Горение/);assert.match(html,/Кровотечение/);assert.match(html,/Утомление 2/);assert.match(html,/Паника/);
  assert.match(figureChips(figureModel({zones})),/Состояний нет/);
  assert.match(figureChips(figureModel({zones})),/пусто/);
});

test('значки снаряжения на фигурке отключаются для стиля без силуэта', () => {
  const marks={items:[{name:'Лазерная трость',kind:'gear',zones:['rightArm'],icon:'fa-gun',active:true,lines:['свет'],off:[]}],global:[]};
  const svg='<svg></svg>';
  assert.match(figureWithMarks(svg,marks).figure,/kor-mark /);
  const off=figureWithMarks(svg,marks,{overlay:false});
  assert.ok(!off.figure.includes('class="kor-mark '));assert.match(off.legend,/Лазерная трость/);
  assert.equal(FIGURE_STYLES.find(s=>s.id==='dossier').marks,false);
});
