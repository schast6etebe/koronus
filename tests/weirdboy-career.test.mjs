import test from 'node:test';
import assert from 'node:assert/strict';
import {explorer} from '../core/catalog.mjs';
import {originBranches,initialWounds,ORIGIN_ROWS} from '../origins/catalog.mjs';
import {applyOriginDerived} from '../origins/runtime.mjs';
import {xenosCareer,xenosFate,xenosEffects,xenosCheckOptions,xenosCheckEffects,xenosRolls,isOrk} from '../origins/xenos.mjs';
import {withOriginAssets,syncCareerPowerItems} from '../origins/assets.mjs';
import {startingBases} from '../core/starting-characteristics.mjs';
import {characterSheetTheme} from '../character/scripts/themes.mjs';
import {psychicProfile} from '../psychic/model.mjs';
import {effectiveStat} from '../features/model.mjs';
import {hasTalent,talentRank} from '../talents/model.mjs';
import {talents} from '../core/talents.mjs';
import {ARMOR_BY_ID} from '../defenses/armor-catalog.mjs';
let seq=0;globalThis.foundry={utils:{randomID:()=>String(++seq)}};globalThis.game={time:{worldTime:0}};
function actor(career='Чудила',selection={},confirmed=true){const a={system:explorer(),flags:{koronus:{originSelections:{career:selection},originConfirmed:{career:confirmed?career:''}}},items:[],getFlag(n,k){return this.flags[n]?.[k]}};a.system.bio.originPath.career.value=career;a._source={system:structuredClone(a.system)};return a;}
function apply(a){a.system=structuredClone(a._source.system);applyOriginDerived(a);}

test('Чудила is a selectable career with clan choice and no oddboy aptitude',()=>{
 assert.ok(ORIGIN_ROWS.find(r=>r.key==='career').options.includes('Чудила'));
 const a=actor('Чудила',{clan:'Кровавые топоры'});
 const ids=originBranches(a,'career').map(b=>b.id);
 assert.ok(ids.includes('clan'));
 for(const id of ['oddboy','clanStat','clanSkill','driverSkill','gun','blade','trophy'])assert.ok(!ids.includes(id),id);
 a.flags.koronus.originSelections.career.clan='Змеекусы';
 assert.ok(originBranches(a,'career').some(b=>b.id==='clanSkill'));
 assert.equal(xenosRolls(a).length,0,'у чудилы нет стартовых зубов');
});
test('confirmed Чудила receives psyker grants, ork racial traits and Brutal Charge',()=>{
 const a=actor('Чудила',{clan:'Кровавые топоры'});apply(a);
 assert.equal(xenosCareer(a),'Чудила');
 for(const name of ['Сила войны!','Жестокий натиск','Неистовый натиск','Владение ксенооружием','Чуждый Империуму','С чужаком не заговаривай'])assert.ok(hasTalent(a,name),name);
 for(const key of ['awareness','psyniscience','survival','intimidate'])assert.ok(a.system.skills[key].advance>=1,key);
 assert.ok(a.system.skills.commonLore.specialities.orks.taken);assert.ok(a.system.skills.commonLore.specialities.imperium.taken);assert.ok(a.system.skills.concealment.advance>=1);
 assert.equal(a.system.characteristics.perception.modifier,-5,'кровавые топоры-чудилы не получают +3');
 assert.equal(a.system.characteristics.strength.modifier,10);
 assert.equal(effectiveStat(a,'t').bonus,6,'Сверхъестественная Выносливость ×2');
 assert.ok(isOrk(a));
 assert.equal(talentRank(a,'Пси-рейтинг'),1,'стартовый пси-рейтинг 1');
 assert.ok(xenosEffects(a).talents.includes('Клан орков (Кровавые топоры)'));
});
test('Чудила wounds are 2×TB+1d5 without Unnatural Toughness; Fate 1 or 2; no corruption',()=>{
 const a=actor('Чудила');a._source.system.corruption=12;apply(a);
 const t=Math.floor((a.system.characteristics.toughness.base+a.system.characteristics.toughness.advance+a.system.characteristics.toughness.modifier)/10);
 assert.equal(initialWounds(a,3),2*t+3);
 assert.equal(xenosFate(a,5),1);assert.equal(xenosFate(a,6),2);
 assert.equal(a.system.corruption,0);
});
test('Чудила starts with the brass lightning rod, squig hide and weirdboy oddments',()=>{
 const a=actor('Чудила');const kit=withOriginAssets(a,'career');
 assert.equal(kit.weapons[0].name,'Медный громоотвод');
 assert.equal(kit.armorItems[0].profileId,'orkSquigSkin');assert.equal(kit.armorItems[0].name,'Жилет и штаны из шкуры сквига');
 assert.ok(ARMOR_BY_ID.orkSquigSkin.primitiveForNonOrk);
 for(const name of ['Яркая одежда','Вычурная шапка','Набор костей и черепов побеждённых врагов','Мешочек с ингредиентами для ритуалов'])assert.ok(kit.gear.some(g=>g.name===name),name);
});
test('Чудила shares ork bases, an ork sheet headed for the weirdboy, and the Waaagh! psychic profile',()=>{
 assert.deepEqual(startingBases('Чудила'),startingBases('Орксар'));
 const theme=characterSheetTheme('Чудила');assert.equal(theme.id,'ork');assert.equal(theme.heading,'ЛИСТ ЧУДИЛЫ');
 assert.equal(characterSheetTheme('Орксар').heading,'ЛИСТ ОРКСАРА');
 const a=actor('Чудила');apply(a);
 assert.equal(psychicProfile(a).nature,'waaagh');assert.deepEqual(psychicProfile(a).disciplines,['waaagh']);
 assert.equal(psychicProfile(actor('Орксар')).nature,'bound');
});
test('confirming Чудила creates the basic Power surge item once and removes it with the career',async()=>{
 const a=actor('Чудила');const items=[];
 a.items=items;a.createEmbeddedDocuments=async(_t,rows)=>{for(const r of rows)items.push({...r,id:'i'+items.length,type:r.type,getFlag:(n,k)=>r.flags[n][k]});};
 a.deleteEmbeddedDocuments=async(_t,ids)=>{for(const id of ids)items.splice(items.findIndex(i=>i.id===id),1);};
 await syncCareerPowerItems(a);await syncCareerPowerItems(a);
 assert.deepEqual(items.map(i=>i.flags.koronus.psychic.powerId),['waaaghSurge']);
 a.flags.koronus.originConfirmed.career='Орксар';await syncCareerPowerItems(a);
 assert.equal(items.length,0);
});
test('alien penalties apply to the weirdboy as optional check conditions',()=>{
 const a=actor('Чудила');apply(a);
 assert.ok(xenosCheckOptions(a,{skill:'charm',stat:'fel'}).some(o=>o.id==='tauHumanSocial'));
 assert.equal(xenosCheckEffects(a,{skill:'charm',stat:'fel',tauHumanSocial:true}).find(e=>e.type==='modifier').value,-20);
 assert.equal(xenosCheckEffects(a,{skill:'commonLore',speciality:'imperium',stat:'int'}).find(e=>e.type==='modifier').value,-10);
});
test('the weirdboy talents are in the player talent catalogue',()=>{
 for(const name of ['Сила войны!','Больше силы!','Варпоголовый','Громкий крик','Зог!','Куча силы!','Няньки','Сверкающие сквиги','Светящаяся палка','Светящийся пузырь','Хватит!','Через космос!','Жестокий натиск'])assert.ok(talents.some(t=>t.name===name),name);
});
