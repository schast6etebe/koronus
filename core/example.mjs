import {newWeapon,emptyCombat} from '../character/scripts/combat.mjs';
import {freshDynasty} from '../factions/scripts/model.mjs';
export async function createExample(){
 if(!game.user.isGM)throw Error('Пример создаёт ведущий.');
 const combat=emptyCombat();
 combat.weapons=[{...newWeapon('carbine'),name:'Карабин команды досмотра',weaponClass:'Основное',damage:'1d10+3',ammo:24,ammoMax:24,range:80,equipped:true,shots:{single:1,semi:3,auto:6}}];
 combat.armor.body={name:'Бронежилет',rating:4};
 const tag=(key,flags={})=>({koronus:{example:key,...flags}});
 const docs=[
 {type:'acolyte',name:'Ирина Вейль · старший помощник',flags:tag('officer',{combatData:combat}),system:{characteristics:{ballisticSkill:{base:42},agility:{base:38}},skills:{command:{advance:1}},bio:{notes:'У кромки системы молчит старый маяк. Вернуть связь прежде, чем подойдёт караван.'}}},
 {type:'voidship',name:'«Вторая заря» · транспорт',flags:tag('ship'),items:[{name:'Дорсальная батарея',type:'battery',system:{strength:3,bonus:2}},{name:'Грузовая палуба',type:'component',system:{power:2,space:3}}]},
 {type:'endeavour',name:'Вернуть маяк в строй',flags:tag('endeavour'),system:{required:300,reward:1},items:[{type:'objective',name:'Найти станцию',system:{theme:'Исследование',points:100}},{type:'objective',name:'Восстановить питание',system:{theme:'Технологии',points:0}}]},
 {type:'colony',name:'Предел Вейля · станция снабжения',flags:tag('colony'),system:{size:2,kind:'Промышленная',governor:'Префект Линн'}},
 {type:'vehicle',name:'Палубный тягач',flags:tag('vehicle'),system:{front:12,side:8,rear:6,integrity:14}}];
 for(const d of docs){
  if(!game.actors.some(a=>a.getFlag('koronus','example')===d.flags.koronus.example))await Actor.create(d);
 }
 if(!game.journal.some(j=>j.getFlag('koronus','example')==='dynasty')){
  const data=freshDynasty('Вейль · учебная династия');data.resources.profitFactor=40;
  await JournalEntry.create({name:data.name,flags:tag('dynasty',{kind:'dynasty',data}),ownership:{default:0}});
 }
 ui.notifications.info('Учебный рейс готов. Откройте лист Ирины Вейль.');
}

