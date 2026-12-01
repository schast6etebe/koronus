// Таланты Механикус: парение, магнетизм, энергия, благословение оружия (базовая книга, гл. IV).
const now=()=>Number(globalThis.game?.time?.worldTime)||0;
const meters=(scene,a,b)=>{const size=Number(scene?.grid?.size)||100,dist=Number(scene?.grid?.distance)||1;return Math.hypot((a.x||0)-(b.x||0),(a.y||0)-(b.y||0))/size*dist;};
const tokenOf=actor=>actor?.token||actor?.getActiveTokens?.()[0]?.document;

export const MECH_ACTIONS={
  'Магнитная благодать':{id:'maglevGrace',activation:'half',label:'Магнитная благодать · парить 1к10+БВ минут (вся энергия катушки)'},
  'Магнитное вознесение':{id:'maglevTranscendence',activation:'half',label:'Магнитное вознесение · парить 2к10+БВ минут, двигаться со скоростью бега (половина катушки)'},
  'Притягивание железа':{id:'ferricLure',activation:'full',label:'Притягивание железа · тест Силы воли: металлический предмет до БСВ кг из 20 м в руки'},
  'Призыв железа':{id:'ferricSummons',activation:'full',label:'Призыв железа · тест Силы воли: предметы до 2×БСВ кг из 40 м в руки'},
  'Светоносный заряд':{id:'luminenCharge',activation:'free',label:'Светоносный заряд · минута ритуала: тест Выносливости — запитать механизм'},
  'Благословение оружия':{id:'gunBlessing',activation:'full',label:'Благословение оружия · тест Интеллекта: снять осечки с оружия в 10 м (до БИ единиц)'},
};
export const LUMINEN_DIFFICULTY=[[10,'Простая (+10): простая батарея, люминатор'],[0,'Средняя (+0): батарея лазгана, инфопланшет, аппаратура мостика'],[-10,'Трудная (−10): пробивной заряд, электроника челнока, сервочереп'],[-20,'Сложная (−20): батарея лазпушки, сервитор, гололит мостика'],[-30,'Очень сложная (−30): центральный когитатор, машинный дух реактора, ксенотех']];

/** Состояние парения и катушки. */
export function hovering(actor){const f=actor?.getFlag?.('koronus','maglev');return !!(f&&now()<Number(f.until));}
export function coilCharge(actor){const c=actor?.getFlag?.('koronus','maglevCoil');return c==null?1:Number(c);}

export async function runMechAction(actor,id,log,c,{featureCheck,spendAction,effectiveStat}){
  const combat=globalThis.game?.combat,inCombat=!!combat?.started&&combat.combatants?.some?.(x=>x.actor?.id===actor.id);
  const cost={half:1,full:2}[MECH_ACTIONS[Object.keys(MECH_ACTIONS).find(k=>MECH_ACTIONS[k].id===id)]?.activation];
  if(id==='maglevGrace'||id==='maglevTranscendence'){
    const grand=id==='maglevTranscendence',need=grand?0.5:1,coil=coilCharge(actor);
    if(coil<need)throw Error('Конденсаторная катушка разряжена — нужна перезарядка (кнопка «Катушка заряжена» или «Подзарядка плоти»).');
    if(inCombat)await spendAction(actor,1,false,false,false,MECH_ACTIONS[grand?'Магнитное вознесение':'Магнитная благодать'].label.split(' ·')[0]);
    const tb=effectiveStat(actor,'t').bonus,minutes=(await log.roll(grand?'2d10':'1d10')).total+tb;
    await actor.setFlag('koronus','maglev',{until:now()+minutes*60,grand});await actor.setFlag('koronus','maglevCoil',Math.max(0,coil-need));
    log.lines.push(`${grand?'Магнитное вознесение':'Магнитная благодать'}: парит в 20–30 см над землёй ${minutes} мин. Каждый раунд поддержание — частичное действие.${grand?' При передвижении — скорость бега; при падении урона нет.':' При падении — лишь 1к10+3 ударного.'} Катушка: ${Math.round(Math.max(0,coil-need)*100)}%.`);
    return log;
  }
  if(id==='electrical'){await actor.setFlag('koronus','maglevCoil',1);log.lines.push('Конденсаторная катушка заряжена.');return null;}
  if(id==='coilRecharge'){await actor.setFlag('koronus','maglevCoil',1);log.lines.push('Конденсаторная катушка заряжена.');return log;}
  if(id==='ferricLure'||id==='ferricSummons'){
    const big=id==='ferricSummons';if(inCombat)await spendAction(actor,2,false,false,false,big?'Призыв железа':'Притягивание железа');
    const r=await featureCheck(actor,{stat:'wp',purpose:'talent:'+id},log,{label:big?'Призыв железа':'Притягивание железа'});
    const wpb=effectiveStat(actor,'wp').bonus;
    log.lines.push(r.success?`${big?'Призыв железа':'Притягивание железа'}: незакреплённые металлические предметы до ${big?2*wpb:wpb} кг из ${big?40:20} м${big?'':' в поле зрения'} летят в руки.`:'Металл не откликнулся.');
    return log;
  }
  if(id==='luminenCharge'){
    if(inCombat)throw Error('Ритуал занимает минуту — вне боя.');
    const mod=Number(c.difficulty)||0,r=await featureCheck(actor,{stat:'t',purpose:'talent:luminenCharge'},log,{modifier:mod,label:`Светоносный заряд (${mod>=0?'+':''}${mod})`});
    if(r.success)log.lines.push('Светоносный заряд: механизм запитан.');
    else{await actor.update({'system.fatigue.value':(Number(actor.system.fatigue?.value)||0)+1});log.lines.push('Светоносный заряд: не удалось; +1 уровень усталости.');}
    return log;
  }
  if(id==='gunBlessing'){
    if(inCombat)await spendAction(actor,2,false,false,false,'Благословение оружия');
    const r=await featureCheck(actor,{stat:'int',purpose:'talent:gunBlessing'},log,{label:'Благословение оружия: Интеллект'});
    if(!r.success){log.lines.push('Духи оружия не ублажены.');return log;}
    const {record,saveWeapon}=await import('../weapons/runtime.mjs');
    const me=tokenOf(actor),scene=me?.parent;
    const owners=[actor,...(scene?Array.from(scene.tokens||[]).filter(t=>t.actor&&t.id!==me.id&&meters(scene,t,me)<=10).map(t=>t.actor):Array.from(globalThis.game?.user?.targets||[]).map(t=>(t.document||t).actor).filter(Boolean))];
    let left=effectiveStat(actor,'int').bonus;const fixed=[];
    for(const owner of owners){for(const w of record(owner).weapons.filter(x=>x.jammed)){if(left<=0)break;await saveWeapon(owner,{...w,jammed:false});fixed.push(`${owner.name}: ${w.name}`);left--;}}
    log.lines.push(fixed.length?`Благословение оружия: осечки сняты — ${fixed.join('; ')}.`:'Благословение оружия: в 10 м нет заклинившего оружия.');
    return log;
  }
  return null;
}
