import {STORM_AMMUNITION} from './storm-ammunition.mjs';
import {STORM_SPECIAL_AMMUNITION} from './storm-special-ammunition.mjs';
import {ADDITIONAL_AMMUNITION} from './additional-ammunition.mjs';
import {CORE_SPECIAL_AMMUNITION} from './core-special-ammunition.mjs';
import {FAITH_AMMUNITION} from './faith-ammunition.mjs';
import {ONLY_WAR_AMMUNITION} from './only-war-ammunition.mjs';
// Rogue Trader RU 1.03.01, table 5-6. Special-only grenades retain their
// printed effects as notes; no damage is invented for a dash in the table.
export const AMMUNITION=Object.freeze([
 {id:'fragRocket',name:'Фраг-ракета',launcher:'rocket',damage:'2d10',type:'Взрывной',pen:4,traits:['blast'],radius:6,weight:1},
 {id:'krakRocket',name:'Крак-ракета',launcher:'rocket',damage:'3d10+10',type:'Взрывной',pen:10,traits:['blast'],radius:1,weight:1},
 {id:'fragGrenade',name:'Фраг-граната',launcher:'grenade',damage:'2d10',type:'Взрывной',pen:0,traits:['blast'],radius:4,weight:0.5},
 {id:'krakGrenade',name:'Крак-граната',launcher:'grenade',damage:'2d10+4',type:'Взрывной',pen:6,traits:[],weight:0.5},
 {id:'plasmaGrenade',name:'Плазменная граната',launcher:'grenade',damage:'1d10+6',type:'Энергетический',pen:6,traits:['blast'],radius:1,weight:4},
 {id:'smokeGrenade',name:'Дымовая граната',launcher:'grenade',damage:'0',type:'Ударный',pen:0,traits:['smoking'],weight:0.5,notes:'Не наносит урон. Дым мешает зрительному обнаружению; размеры и время действия — по правилу «Дымовое».'},
 {id:'flashGrenade',name:'Ослепляющая граната',launcher:'grenade',damage:'0',type:'Ударный',pen:0,traits:['smoking'],weight:0.5,notes:'Не наносит урон. Проверьте правила ослепляющего газа и сопротивления цели.'},
 {id:'stunGrenade',name:'Оглушающая граната',launcher:'grenade',damage:'0',type:'Ударный',pen:0,traits:['blast'],radius:3,weight:0.2,notes:'Не наносит ран. Эффект оглушения определяется по описанию гранаты.'},
 {id:'toxicGrenade',name:'Вирусная граната',launcher:'grenade',damage:'3d10',type:'Ударный',pen:0,traits:['toxic'],weight:0.5,notes:'Последующие заражения случайных целей требуют решения ведущего.'},
 {id:'herbicideGrenade',name:'Гербицидная граната',launcher:'grenade',damage:'3d10',type:'Энергетический',pen:0,traits:['blast'],radius:3,weight:0.5,notes:'Наносит урон только растениям.'},
 {id:'xenoniteGrenade',name:'Ксенонитевая граната',launcher:'grenade',damage:'4d10+4',type:'Режущий',pen:6,traits:['blast','tearing'],radius:1,weight:0.5},
 {id:'hallucinogenGrenade',name:'Галлюциногенная граната',launcher:'grenade',damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Особый эффект вместо числового урона; примените описание гранаты.'},
 {id:'photonGrenade',name:'Фотонная вспышка',launcher:'grenade',damage:'0',type:'Энергетический',pen:0,traits:[],weight:0.5,notes:'Особый эффект вместо числового урона; примените описание гранаты.'},
 ...STORM_AMMUNITION,
 ...STORM_SPECIAL_AMMUNITION,
 ...CORE_SPECIAL_AMMUNITION,
 ...ADDITIONAL_AMMUNITION,
 ...FAITH_AMMUNITION,
 ...ONLY_WAR_AMMUNITION,
 {id:'geodeGrenade',name:'Эгарийская жеода',launcher:'grenade',damage:'2d10+3',type:'Режущий',pen:4,traits:['blast'],radius:3,weight:0.5}
]);
export const launcherKind=w=>w.launcherType||((w.bookTemplate||w.name).includes('Ракетная установка')?'rocket':'grenade');
export const ammoChoices=w=>AMMUNITION.filter(a=>a.launchers?a.launchers.includes(launcherKind(w)):a.launcher===(launcherKind(w)==='mortar'?'rocket':launcherKind(w)));
export function equipAmmunition(w,ammo){
 if(!ammoChoices(w).some(a=>a.id===ammo?.id))throw Error('Этот снаряд не подходит к оружию.');
 const traits=new Set((w.traits||[]).filter(id=>!(w.ammoTraits||[]).includes(id)));
 for(const id of ammo.traits)traits.add(id);
 return {...w,damage:ammo.damage,damageType:ammo.type,penetration:ammo.pen,traits:[...traits],ammoTraits:ammo.traits,
  propertyParameters:{...w.propertyParameters,radius:ammo.radius||3},ammoProfile:ammo.id,ammoProfileNotes:ammo.notes||'',needsAmmoProfile:false,needsDamageType:false};
}

// 0.116.0: особые патроны для обычного стрелкового оружия (смена типа при перезарядке).
const ROUND_WORDS={bolt:/болт/i,stub:/стаб|автопист|автоган|ручн[ая]+ пушк|револьвер|автокарабин|твердотельн|винтовк/i,laser:/лаз/i,flame:/огнем|зажигат|прометий/i,
 plasma:/плазм/i,melta:/мельт|инферно/i,primitive:/лук|арбалет|примитив/i,exotic:/игл|сюрикен|стрелом/i};
const SHOTGUN=/дробовик|картечниц/i;
/** Особые патроны, которые по тексту «Используется с» подходят к оружию (плюс «любое» оружие). */
export function specialRoundChoices(w){
  if(!w||w.kind!=='ranged'||w.bookFamily==='launcher'||w.grenadeAmmoId)return [];
  const name=String(w.bookTemplate||w.name||''),fam=w.bookFamily||w.family||'';
  return AMMUNITION.filter(a=>a.specialRounds).filter(a=>{
    const ap=String(a.applies||'');
    if(/любо[ейм]/i.test(ap)&&!/огнем|болтерн/i.test(ap.split(/люб/i)[0]))return true;
    if(SHOTGUN.test(name))return SHOTGUN.test(ap);
    if(name&&ap.toLowerCase().includes(name.toLowerCase()))return true;
    return ROUND_WORDS[fam]?.test(ap)||false;
  });
}
