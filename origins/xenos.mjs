import {ARMOR_BY_ID} from '../defenses/armor-catalog.mjs';
import {racialStartingBonuses} from '../core/starting-characteristics.mjs';
import {center,scale} from '../play/geometry.mjs';
/** Into the Storm RU 1.03, pp.41–44, 52–57; «Руководство по персонажам-оркам» (Чудила). Pure, source-aware career grants. */
export const XENOS_CAREERS=['Орксар','Чудила','Круут-наёмник','Воин Огня тау'];
export const ORK_CAREERS=Object.freeze(['Орксар','Чудила']);
export const isOrkCareer=name=>ORK_CAREERS.includes(name);
/** An ork by confirmed career, or an NPC explicitly flagged as an ork. */
export function isOrk(actor,{draft=false}={}){return isOrkCareer(xenosCareer(actor,{draft}))||actor?.getFlag?.('koronus','species')==='ork';}
export function xenosCareer(actor,{draft=false}={}){
 const name=actor?.system?.bio?.originPath?.career?.value,confirmed=actor?.getFlag?.('koronus','originConfirmed');
 return XENOS_CAREERS.includes(name)&&(draft||!confirmed||!Object.hasOwn(confirmed,'career')||confirmed.career===name)?name:'';
}
const b=(id,label,options)=>({id,label,options:options.map(v=>Array.isArray(v)?v:[v,v])});
export const KROOT_KINDS=['Гибриды зеленокожих','Ловчие','Отважные охотники','Охотники за головами','Хитроумные гибриды'];
export const ORK_CLANS=['Гоффы','Злые солнца','Змеекусы','Кровавые топоры','Плохие луны','Смерточерепа'];
export const TAU_APTITUDES=['Быстрый как ветер','Искусный механик','Неустрашимый защитник','Первопроходец','Пример для подражания','Умелый охотник'];
export const XENOS_NOTES={
 'Род круутов (Ловчие)':'Скрытность и Бесшумность можно проверять свободным действием, даже на виду. Игрок объявляет это действие сам.',
 'Род круутов (Охотники за головами)':'Автоматический успех Выносливости против Отравленного. Клюв теряет Примитивное и получает Отравленное.',
 'Род круутов (Хитроумные гибриды)':'+10 Интеллект, +5 к Бартеру и Обману, +1 инициатива.',
 'Род круутов (Гибриды зеленокожих)':'+10 Выносливости после определения стартовых ран. Этот бонус не повышает стартовые раны.',
 'Род круутов (Отважные охотники)':'+5 Дальний бой, +5 Звероводство, +10 сопротивление страху и подавлению.',
 'Клан орков (Гоффы)':'Самые большие и свирепые орки. +3 к Силе — учтено в характеристике.',
 'Клан орков (Злые солнца)':'Помешаны на скорости: умения «Вождение (Наземная техника)» и «Пользование техникой» — выданы.',
 'Клан орков (Змеекусы)':'Дикари-традиционалисты: одно умение (Выживание, Выслеживание или Звероводство) и «Сопротивляемость (Токсины)» — выданы.',
 'Клан орков (Кровавые топоры)':'Переняли человеческую тактику. Орксар: Обыденное знание (Империум) или Скрытность и +3 к Восприятию или Ловкости. Чудила: оба умения, без прибавки к характеристике. Выдано по выбору.',
 'Клан орков (Смерточерепа)':'Суеверные мародёры: Пользование техникой или Ловкость рук и талант «Мелюзга». Синяя раскраска и обереги считаются талисманом.',
 'Сверхъестественная Выносливость (×2)':'Бонус Выносливости удваивается во всех механиках (урон, усталость, тесты с БВ). Не учитывается в стартовых ранах.',
 'Сверхъестественная Сила (×2)':'Бонус Силы удваивается во всех механиках: урон в ближнем бою, захват, переносимый вес.',
 'Коренастое':'+20 к тестам сопротивления захвату и «Нокдауну». В захвате учитывается автоматически.',
 'Природное оружие (Клюв)':'Клюв круута — природное оружие, всегда «в руках»; не может быть обезоружен. Профиль выдан в оружии.',
 'Клан орков (Плохие луны)':'+20 Бартер с орками и +10 к приобретению орочьего снаряжения / у орков-торговцев. Приобретение с этим контекстом подтверждает ГМ.',
 'Трупоед':'Свежий труп даёт временные раны в размере его немодифицированного БВ, не выше собственного БВ, на БВ часов. Новая трапеза заменяет прежний запас. В течение 2×БВ часов естественное лечение вдвое быстрее, иное лечение восстанавливает на 1 рану больше. Трапезу, временные раны и лечение пока учитывают игрок и ГМ.',
 'Выживание в диких краях':'+10 к Скрытности, Слежке и Бесшумности; леса и джунгли считаются открытой местностью. Бонус тестов отключается в броне с ОБ выше 3.',
 'Физиология круутов':'Броня с ОБ выше 3 отключает Выживание в диких краях и Сверхъестественное Восприятие. Человеческое снаряжение после подгонки становится на ступень менее доступным.',
 'Наёмник':'При сопротивлении страху и подавлению можно использовать доход вместо Силы воли. Выбор дохода требует указанного дохода династии; при ручном тесте впишите его целевое значение.',
 'А ну работай!':'Орочье оружие теряет Ненадёжное в руках орка. Обычное неорочье оружие этого преимущества не получает.',
 'Здоровяк орков':'Сверхъестественная Выносливость (×2), Коренастое, Железная челюсть, Каменная кожа. +20 к тестам Медицины для лечения орка.',
 'Кто сильнее, тот и прав':'В общении с зеленокожими можно заменить Командование Запугиванием; один тест действует на число зеленокожих не выше БС. Применение замены определяют игрок и ГМ.',
 'Чувство локтя':'+10 к сопротивлению страху и подавлению за каждого дружественного орка в пределах 10 м. По токенам считается автоматически; без токенов число отмечается в окне проверки.',
 'Создан для драки':'Выдаёт Неистовый натиск и Владение ксенооружием (Орочье). Чудила дополнительно получает особенность «Жестокий натиск».',
 'Жестокий натиск':'Особенность чудилы («Руководство по персонажам-оркам»). Текст особенности в этих книгах не приведён; в линейке Warhammer 40,000 RPG она даёт +3 к урону атак, совершённых натиском. Применяет ведущий.',
 'Орочья природа':'Не получает порчу. Безумие до 100 не оказывает обычных эффектов; при 100 орк выходит из игры. Орка невозможно соблазнить.',
 'Во имя Высшего блага!':'Раз за сцену +10 к тесту при исполнении прямого приказа другого тау; при значительной опасности ради группы ведущий может повысить бонус до +30.',
 'С чужаком не заговаривай':'Общение с людьми: тесты Товарищества в обе стороны на две ступени сложнее (обычно −20). Не действует на тех, кому персонаж доверяет. Долгое присутствие ксеноса на человеческом корабле снижает боевой дух на 2.',
 'Чуждый Империуму':'−10 к Обыденному, Учёному и Запретному знанию об Империуме.',
 'Выявленная склонность (Быстрый как ветер)':'Раз за сцену реакцией двигаться на половинной скорости при управлении техникой или боескафандром; можно принять на себя следующую атаку по союзнику-тау в 3 м.',
 'Выявленная склонность (Искусный механик)':'Помощь союзнику-тау в Пользовании техникой даёт +20 вместо +10.',
 'Выявленная склонность (Неустрашимый защитник)':'После успешного натиска союзные тау в ближнем бою с этой целью могут отступить свободным действием.',
 'Выявленная склонность (Первопроходец)':'После успешной Скрытности союзные тау в 20 м получают +10 к следующей Скрытности в этой сцене.',
 'Выявленная склонность (Пример для подражания)':'«Делай как я»: частичное действие; союзные тау в 10 м получают +10 к тому же частичному действию после следующего действия персонажа до его следующего хода.',
 'Выявленная склонность (Умелый охотник)':'«Выявление слабостей»: полное действие и Дальний бой +0; при успехе союзные тау могут целиться в выбранную зону цели, получая ББ +2 и ещё +1 за каждую степень успеха.',
};
export function xenosBranches(actor){
 const career=xenosCareer(actor,{draft:true}),s=actor.getFlag?.('koronus','originSelections')?.career||{};
 if(career==='Круут-наёмник')return [b('kindred','Род круутов',KROOT_KINDS)];
 if(career==='Воин Огня тау')return [b('aptitude','Выявленная склонность',TAU_APTITUDES)];
 if(!isOrkCareer(career))return [];
 const weirdboy=career==='Чудила';
 // Чудила уже является сумасбродом: врождённой склонности у него нет.
 const out=[b('clan','Клан орков',ORK_CLANS),...(weirdboy?[]:[b('oddboy','Врождённая склонность',[['none','Без склонности (отступление от книги)'],'Водила','Док','Зверобой','Мек','Сквиговод'])])];
 if(s.clan==='Змеекусы')out.push(b('clanSkill','Умение Змеекуса',[['survival','Выживание'],['tracking','Выслеживание'],['wrangling','Звероводство']]));
 if(s.clan==='Кровавые топоры'&&!weirdboy)out.push(b('clanSkill','Умение Кровавых топоров',[['commonLore.imperium','Обыденное знание (Империум)'],['concealment','Скрытность']]),b('clanStat','Характеристика Кровавых топоров',[['per','Восприятие +3'],['ag','Ловкость +3']]));
 if(s.clan==='Смерточерепа')out.push(b('clanSkill','Умение Смерточерепов',[['techUse','Пользование техникой'],['sleightOfHand','Ловкость рук']]));
 if(!weirdboy&&s.oddboy==='Водила')out.push(b('driverSkill','Умение Водилы',[['drive.groundVehicle','Вождение (Наземная техника)'],['pilot.flyers','Пилотирование (Воздушная техника)'],['pilot.spacecraft','Пилотирование (Космические суда)']]));
 return out;
}
export function xenosEffects(actor){
 const career=xenosCareer(actor),s=actor.getFlag?.('koronus','originSelections')?.career||{};
 const stats={},skills=[],talents=[];const add=(id,n)=>stats[id]=(stats[id]||0)+n;
 Object.assign(stats,racialStartingBonuses(career));
 if(career==='Воин Огня тау'){
  talents.push('Во имя Высшего блага!','С чужаком не заговаривай','Чуждый Империуму');
  if(TAU_APTITUDES.includes(s.aptitude))talents.push(`Выявленная склонность (${s.aptitude})`);
 }else if(career==='Круут-наёмник'){
  talents.push('Трупоед','Выживание в диких краях','Физиология круутов','Сверхъестественная Сила (×2)','Природное оружие (Клюв)');
  if(s.kindred==='Гибриды зеленокожих')add('t',10);
  if(s.kindred==='Хитроумные гибриды')add('int',10);
  if(s.kindred==='Отважные охотники')add('bs',5);
  if(s.kindred)talents.push(`Род круутов (${s.kindred})`);
 }else if(isOrkCareer(career)){
  const weirdboy=career==='Чудила';
  talents.push('А ну работай!','Здоровяк орков','Кто сильнее, тот и прав','Создан для драки','Чувство локтя','Орочья природа','Сверхъестественная Выносливость (×2)','Коренастое','Железная челюсть','Каменная кожа','Неистовый натиск','Владение ксенооружием (Орочье)');
  // «Руководство по персонажам-оркам»: чудила получает Жестокий натиск и общие для орков черты чужака.
  if(weirdboy)talents.push('Жестокий натиск','С чужаком не заговаривай','Чуждый Империуму');
  if(s.clan){talents.push(`Связи (${s.clan})`,`Клан орков (${s.clan})`);}
  if(s.clan==='Гоффы')add('s',3);
  if(s.clan==='Злые солнца')skills.push('drive.groundVehicle','techUse');
  if(s.clan==='Змеекусы'){if(['survival','tracking','wrangling'].includes(s.clanSkill))skills.push(s.clanSkill);talents.push('Сопротивляемость (Токсины)');}
  if(s.clan==='Кровавые топоры'){
   if(weirdboy)skills.push('commonLore.imperium','concealment');
   else{if(['commonLore.imperium','concealment'].includes(s.clanSkill))skills.push(s.clanSkill);if(['per','ag'].includes(s.clanStat))add(s.clanStat,3);}
  }
  if(s.clan==='Смерточерепа'){if(['techUse','sleightOfHand'].includes(s.clanSkill))skills.push(s.clanSkill);talents.push('Мелюзга');}
  if(!weirdboy){
   if(s.oddboy==='Водила'&&['drive.groundVehicle','pilot.flyers','pilot.spacecraft'].includes(s.driverSkill))skills.push(s.driverSkill);
   if(s.oddboy==='Док'){add('int',5);skills.push('medicae');}
   if(s.oddboy==='Мек'){add('int',5);skills.push('techUse');}
   if(s.oddboy==='Зверобой')skills.push('tracking');
   if(s.oddboy==='Сквиговод')skills.push('wrangling');
  }
 }
 return {career,stats,skills,talents};
}
export function xenosFate(actor,roll,{draft=false}={}){const career=xenosCareer(actor,{draft});if(career==='Воин Огня тау')return 1;return !career||!Number.isInteger(roll)||roll<1||roll>10?null:(isOrkCareer(career)?1:2)+(roll>5?1:0);}
/** 0.136.0: стартовые порча и безумие Only War, которые раньше бросали вручную. */
export const OW_SCAR_ROLLS=Object.freeze({
  career:{'Санкционированный псайкер':{id:'owPsykerCorruption',label:'Санкционированный псайкер: стартовая порча',formula:'1d5',type:'corruption',max:5}},
  owHome:{'Постапокалиптический мир':{id:'owPostApoInsanity',label:'Постапокалиптический мир: стартовое безумие',formula:'1d5',type:'insanity',max:5}},
  owDrawback:{'Потерянная родина':{id:'owLostHomeInsanity',label:'Потерянная родина («Вина спасшихся»): стартовое безумие',formula:'2d10',type:'insanity',max:20},'Осквернённые':{id:'owCorruption',label:'Осквернённые: стартовая порча',formula:'1d10',type:'corruption',max:10},
    'Сломленные потерями':{id:'owInsanity',label:'Сломленные потерями: стартовое безумие',formula:'1d10',type:'insanity',max:10}}});
export function owScarRoll(actor,row){
 const value=actor?.system?.bio?.originPath?.[row]?.value,d=OW_SCAR_ROLLS[row]?.[value];
 if(!d||(row==='career'&&!actor?.system?.bio?.originPath?.career))return null;
 const saved=actor.getFlag?.('koronus','stormRolls')?.[row]?.[d.id];
 return {...d,formulaLabel:d.formula.replace('d','к'),ready:!!saved&&saved.formula===d.formula&&saved.value>=1&&saved.value<=d.max,result:saved?.value};
}
export function xenosRolls(actor,row='career'){
 if(row==='owDrawback'||row==='owHome'){const r=owScarRoll(actor,row);return r?[r]:[];}
 const careerName=actor?.system?.bio?.originPath?.career?.value,careerSel=actor?.getFlag?.('koronus','originSelections')?.career||{};
 const owCareer=owScarRoll(actor,'career');if(owCareer)return [owCareer];
 if(careerName==='Навигатор'&&careerSel.house==='renegade'){
  const saved=actor.getFlag?.('koronus','stormRolls')?.career?.renegadeCorruption;
  return [{id:'renegadeCorruption',label:'Опальный дом: стартовая порча',formula:'1d5',formulaLabel:'1к5',type:'corruption',ready:!!saved&&saved.value>=1&&saved.value<=5,result:saved?.value}];
 }
 if(xenosCareer(actor,{draft:true})!=='Орксар')return [];
 const saved=actor.getFlag?.('koronus','stormRolls')?.career?.teeth;
 return [{id:'teeth',label:'Стартовые зубы',formula:'1d5',formulaLabel:'1к5',type:'teeth',ready:!!saved&&saved.value>=1&&saved.value<=5,result:saved?.value}];
}
export function xenosDescription(actor){
 const career=xenosCareer(actor,{draft:true});
 if(!career)return '';
 const tau=career==='Воин Огня тау';
 const weirdboy=career==='Чудила';
 return `${career} · ${tau?'Руководство по персонажам-тау':weirdboy?'Руководство по персонажам-оркам':'Сквозь шторм'}. По книге ксенос не использует человеческий жизненный путь; остальные строки сохраняются для вашего свободного сочетания. При первом выборе рода занятий девять характеристик бросаются по 2к10; расовые стартовые базы применяются автоматически. При смене роли выпавшие кости сохраняются. Если ранее вы вручную записали расовые значения в «Базу», проверьте их, чтобы расовая прибавка не повторилась. Начальные раны и судьба берутся по расе вместо родного мира. Выберите ${tau?'выявленную склонность и основное оружие':weirdboy?'клан (врождённой склонности у чудилы нет: он уже сумасброд)':career==='Орксар'?'клан, склонность, оружие и трофей; бросьте зубы':'род круутов'}, затем подтвердите карьеру.${weirdboy?' Чудила получает пси-рейтинг 1, талант «Сила войны!», дисциплину «Война!» и базовый приём «Выплеск силы». Скованная мощность и нажим ему недоступны; ПР растёт на 1 за каждого дружественного орка рядом. При дубле вместо психических феноменов бросается «Странности», вместо прорыва Варпа — «Головотряски».':''} Стартовые вещи поступят в имущество; возьмите оружие в руки и наденьте броню. ${tau?'У тау всегда 1 очко судьбы: бросок не требуется. Раны: 2×БВ+1к5+2.':`Для судьбы бросьте 1к10 в блоке начальных значений.${weirdboy?' Раны: 2×БВ+1к5 без Сверхъестественной Выносливости.':''}`} Для ран впишите или бросьте 1к5.`;
}
/** «Чувство локтя»: дружественные орки (и с «Вы почти как орки» — пары не-орков) в 10 м по токенам. */
export function mobRuleCount(actor){
 const scenes=[globalThis.canvas?.scene,...Array.from(globalThis.game?.scenes||[])].filter(Boolean);
 for(const scene of scenes){
  const tokens=Array.from(scene.tokens||[]),own=actor?.token?.parent===scene?actor.token:tokens.find(t=>t.actor?.uuid===actor?.uuid);
  if(!own)continue;
  let px;try{px=scale(scene);}catch{return null;}
  const origin=center(own),names=Object.values(actor.getFlag?.('koronus','talents')||{}).map(t=>String(t?.name||''));
  const almost=names.some(n=>/^Вы почти как орки/i.test(n));
  let orks=0,others=0;
  for(const t of tokens){
   if(t===own||!t.actor||t.actor.uuid===actor.uuid||t.disposition!==own.disposition)continue;
   if(Math.hypot(center(t).x-origin.x,center(t).y-origin.y)/px>10)continue;
   if(isOrk(t.actor))orks++;else if(almost&&t.actor.type!=='vehicle')others++;
  }
  return orks+Math.floor(others/2);
 }
 return null;
}
export function krootFieldcraft(actor){return xenosCareer(actor)==='Круут-наёмник'&&!(actor.getFlag?.('koronus','combatData')?.armorItems||[]).some(i=>i.carried!==false&&i.equipped&&((ARMOR_BY_ID[i.profileId]?.rating||0)+(i.quality==='best'?1:0)>3));}
export function xenosCheckOptions(actor,q){
 const c=xenosCareer(actor),s=actor.getFlag?.('koronus','originSelections')?.career||{},out=[];
 if(c==='Чудила'){
  if(['commonLore','scholasticLore','forbiddenLore'].includes(q.skill)&&!['imperium','imperialCreed'].includes(q.speciality))out.push({id:'imperiumLore',label:'Чуждый Империуму: знание касается Империума (−10)',value:-10});
  if(q.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(q.skill))out.push({id:'tauHumanSocial',label:'С чужаком не заговаривай: общение с представителем иной расы, которому орк не доверяет (−20)',value:-20});
 }
 if(c==='Воин Огня тау'){
  out.push({id:'tauOrder',label:'Во имя Высшего блага!: прямой приказ другого тау (раз за сцену, +10)',value:10});
  out.push({id:'tauOrderDanger',label:'Во имя Высшего блага!: значительная опасность для группы (решение ГМ, +30)',value:30});
  if(['commonLore','scholasticLore','forbiddenLore'].includes(q.skill)&&!['imperium','imperialCreed'].includes(q.speciality))out.push({id:'imperiumLore',label:'Чуждый Империуму: знание касается Империума (−10)',value:-10});
  if(q.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(q.skill))out.push({id:'tauHumanSocial',label:'С чужаком не заговаривай: общение с человеком, которому тау не доверяет (−20)',value:-20});
 }
 if(isOrkCareer(c)&&['fear','pinning'].includes(q.purpose)&&mobRuleCount(actor)==null)for(let n=1;n<=5;n++)out.push({id:`mobRule${n}`,label:`Чувство локтя: ${n} дружественн${n===1?'ый орк':'ых орка'} в 10 м (+${10*n})`,value:10*n});
 if(isOrkCareer(c)&&s.clan==='Плохие луны'&&q.skill==='barter')out.push({id:'orkTrader',label:'Плохие луны: торговля с орками (+20)',value:20});
 if(c==='Круут-наёмник'&&q.stat==='wp')out.push({id:'nonKrootSeduction',label:'Сопротивление соблазнению не-круутом (+20)',value:20});
 return out;
}
export function xenosCheckEffects(actor,q={},options={}){
 const c=xenosCareer(actor),s=actor.getFlag?.('koronus','originSelections')?.career||{},out=[];
 // 0.132.0: огрин Only War — «Сверхъестественные Сила и Выносливость (+2)».
 {const oc=actor?.system?.bio?.originPath?.career?.value,cf=actor?.getFlag?.('koronus','originConfirmed');const oh=actor?.system?.bio?.originPath?.owHome?.value;if((oc==='Огрин'&&cf?.career==='Огрин')||(oh==='Огринский мир'&&cf?.owHome==='Огринский мир'))for(const st of ['s','t'])out.push({type:'bonusAdd',stat:st,value:2,sourceName:`Сверхъестественная ${st==='s'?'Сила':'Выносливость'} (+2) · огрин`,definitionId:`ow:ogryn:${st}`});}
 const add=(value,name)=>out.push({type:'modifier',stat:q.stat,skill:q.skill,value,source:'origin:career',sourceName:name,definitionId:`xenos:${name}`,stackableWithOthers:true});
 if(q.skill==='medicae'&&isOrk(options.target))add(20,'Лечение орка');
 if(c==='Воин Огня тау'){
  if(q.tauOrderDanger)add(30,'Во имя Высшего блага! · опасный приказ');else if(q.tauOrder)add(10,'Во имя Высшего блага! · приказ');
  if((q.imperiumLore||['imperium','imperialCreed'].includes(q.speciality))&&['commonLore','scholasticLore','forbiddenLore'].includes(q.skill))add(-10,'Чуждый Империуму');
  if(q.tauHumanSocial&&(q.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(q.skill)))add(-20,'С чужаком не заговаривай');
 }else if(c==='Круут-наёмник'){
  if(s.kindred==='Охотники за головами')out.push({type:'protection',hazards:['toxic'],sourceName:'Охотники за головами',definitionId:'xenos:toxic'});
  out.push({type:'bonusMultiplier',stat:'s',value:2,sourceName:'Сверхъестественная Сила круутов',definitionId:'xenos:strength'});
  if(krootFieldcraft(actor)&&['concealment','shadowing','silentMove'].includes(q.skill))add(10,'Выживание в диких краях');
  if(s.kindred==='Отважные охотники'){if(q.skill==='wrangling')add(5,'Отважные охотники');if(['fear','pinning'].includes(q.purpose))add(10,'Отважные охотники');}
  if(s.kindred==='Хитроумные гибриды'&&['barter','deceive'].includes(q.skill))add(5,'Хитроумные гибриды');
  if(q.nonKrootSeduction)add(20,'Соблазнение не-круутом');
 }else if(isOrkCareer(c)){
  out.push({type:'bonusMultiplier',stat:'t',value:2,sourceName:'Сверхъестественная Выносливость орков',definitionId:'xenos:toughness'});
  if(['fear','pinning'].includes(q.purpose)){
   const counted=mobRuleCount(actor),declared=Math.max(0,...[1,2,3,4,5].filter(n=>q[`mobRule${n}`]));
   const n=counted??declared;
   if(n>0)add(10*n,`Чувство локтя · ${n} ${counted!=null?'по токенам':'указано'}`);
  }
  if(s.clan==='Плохие луны'&&q.skill==='barter'&&q.orkTrader)add(20,'Плохие луны');
  if(c==='Чудила'){
   if((q.imperiumLore||['imperium','imperialCreed'].includes(q.speciality))&&['commonLore','scholasticLore','forbiddenLore'].includes(q.skill))add(-10,'Чуждый Империуму');
   if(q.tauHumanSocial&&(q.stat==='fel'||['barter','charm','command','commerce','deceive','inquiry','interrogation','intimidate'].includes(q.skill)))add(-20,'С чужаком не заговаривай');
  }
 }
 return out;
}
