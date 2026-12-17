import {STORM_GRENADES} from './storm-ammunition.mjs';
import {AMMUNITION} from './ammunition.mjs';
import {STORM_WEAPONS} from './storm-catalog.mjs';
import {BLACK_MARKET_WEAPONS,TAU_WEAPONS} from './additional-catalog.mjs';
import {BESTIARY_WEAPONS} from './bestiary-catalog.mjs';
import {ORK_GUIDE_WEAPONS} from './ork-guide-catalog.mjs';
import {ADDITIONAL_THROWABLES} from './additional-ammunition.mjs';
import {FAITH_THROWABLES} from './faith-ammunition.mjs';
import {FAITH_WEAPONS,STARS_WEAPONS} from './faith-catalog.mjs';
import {ONLY_WAR_WEAPONS} from './only-war-catalog.mjs';
import {ONLY_WAR_THROWABLES} from './only-war-ammunition.mjs';
import {newWeapon,cleanWeapon} from '../character/scripts/combat.mjs';

// Rogue Trader RU 1.03.01, tables 5-4, 5-7 and 5-8. Damage excludes the
// wielder's Strength in the printed melee tables; add it explicitly here.
const R=(name,family,weaponClass,range,rate,damage,damageType,penetration,ammoMax,reload,traits=[],weight=null,notes='')=>
  ({name,family,kind:'ranged',weaponClass:weaponClass==='Лёгкое'?'Основное':weaponClass,range,rate,damage,damageType,penetration,ammoMax,reload,traits,weight,notes});
const M=(name,family,damage,damageType,penetration,traits=[],weight=null,notes='',weaponClass='Холодное')=>
  ({name,family,kind:'melee',weaponClass,range:1,rate:'1/-/-',damage:damage+(/без бонуса силы/i.test(notes)?'':'+СИЛ'),damageType,penetration,ammoMax:0,reload:0,traits,weight,notes});
const BASE_GRENADES=AMMUNITION.filter(a=>a.launcher==='grenade'&&a.id!=='geodeGrenade').map(a=>({
  name:a.name,family:'grenade',book:'Базовая книга',kind:'ranged',weaponClass:'Метательное',range:1,rangeMultiplier:3,rate:'1/-/-',
  damage:a.damage,damageType:a.type,penetration:a.pen,ammoMax:1,reload:0,traits:a.traits,weight:a.weight??null,
  notes:[a.radius?`Взрыв (${a.radius}).`:'',a.notes||''].filter(Boolean).join(' '),grenade:true,grenadeAmmoId:a.id
}));
export const BOOK_WEAPONS=Object.freeze([
  M('Кулаки','natural','1d5-3','Ударный',0,['primitive'],0,'Безоружный бой: −20 к атаке вооружённого противника; «Кулачный боец» снимает штраф и меняет урон на 1к10−3+БС.','Безоружное'),
  R('Археотехнический лазпистолет','laser','Пистолет',90,'1/3/-','1d10+3','Энергетический',2,70,2,['reliable','accurate'],4),
  R('Дуэльный пистолет Беласко','laser','Пистолет',45,'1/-/-','1d10+5','Энергетический',4,1,2,['accurate'],1.5),
  R('Хеллпистолет «Люций»','laser','Пистолет',35,'1/2/-','1d10+4','Энергетический',7,40,4,[],4),
  R('Хеллган «Люций»','laser','Лёгкое',110,'1/3/-','1d10+4','Энергетический',7,30,4,[],6),
  R('Лазперчатки','laser','Пистолет',50,'1/4/-','1d10+4','Энергетический',1,20,2,['reliable'],3),
  R('Лазкарабин «Локк»','laser','Лёгкое',60,'1/2/-','1d10+3','Энергетический',0,40,4,['reliable'],2.5),
  R('Лазган','laser','Лёгкое',100,'1/3/-','1d10+3','Энергетический',0,60,2,['reliable'],4),
  R('Лазпистолет','laser','Пистолет',30,'1/-/-','1d10+2','Энергетический',0,30,2,['reliable'],1.5),
  R('Длиннолаз','laser','Лёгкое',150,'1/-/-','1d10+3','Энергетический',1,40,2,['reliable','accurate'],4.5),
  R('Лазпушка','laser','Тяжёлое',300,'1/-/-','5d10+10','Энергетический',10,5,4,[],55),
  R('Автоган','stub','Лёгкое',90,'1/3/10','1d10+3','Ударный',0,30,2,[],3.5),
  R('Автопистолет','stub','Пистолет',30,'1/-/6','1d10+2','Ударный',0,18,2,[],2.5),
  R('Автостаб','stub','Пистолет',30,'1/3/-','1d10+3','Ударный',0,9,2,[],1.5),
  R('Дробовик','stub','Лёгкое',30,'1/-/-','1d10+4','Ударный',0,2,4,['scatter'],5),
  R('Пистолет-дробовик','stub','Пистолет',10,'1/-/-','1d10+4','Ударный',0,1,2,['reliable','scatter'],1,'Без удержания двумя руками или перчатки-амортизатора: −10 к Дальнему бою.'),
  R('Помповый дробовик','stub','Лёгкое',30,'1/-/-','1d10+4','Ударный',0,8,4,['scatter'],5),
  R('Ручная пушка','stub','Пистолет',35,'1/-/-','1d10+4','Ударный',2,5,4,[],3),
  R('Стаб-револьвер','stub','Пистолет',30,'1/-/-','1d10+3','Ударный',0,6,4,['reliable'],1),
  R('Тяжёлый стаббер «Ортлак»','stub','Тяжёлое',120,'-/-/10','1d10+5','Ударный',3,200,4,[],35),
  R('Тяжёлый стаббер «Урсид»','stub','Тяжёлое',120,'-/-/10','1d10+5','Ударный',3,40,2,[],35),
  R('Флотская картечница','stub','Тяжёлое',40,'1/3/-','2d10+4','Ударный',0,24,4,['unreliable','scatter'],7),
  R('Флотский пистолет «Марс»','stub','Пистолет',20,'1/3/-','1d10+4','Ударный',0,6,2,['tearing'],3,'Без специальных патронов теряет «Разрывающее».'),
  R('Болтган «Локк»','bolt','Лёгкое',90,'1/2/4','1d10+5','Взрывной',4,24,2,['tearing'],7),
  R('Болт-пистолет «Церера»','bolt','Пистолет',30,'1/2/-','1d10+5','Взрывной',4,8,2,['tearing'],3.5),
  R('Шквалболтер «Марс»','bolt','Лёгкое',90,'1/2/4','1d10+5','Взрывной',4,60,2,['tearing','storm'],9),
  R('Тяжёлый болтер «Соляр»','bolt','Тяжёлое',120,'-/-/10','2d10+2','Взрывной',5,60,2,['tearing'],40),
  R('Инферно-пистолет «Марс»','melta','Пистолет',10,'1/-/-','2d10+8','Энергетический',13,3,2,[],2.5),
  R('Мельта «Марс»','melta','Лёгкое',20,'1/-/-','2d10+8','Энергетический',13,5,4,[],7.5),
  R('Мельта «Мезоа»','melta','Лёгкое',20,'1/-/-','2d10+8','Энергетический',13,10,6,[],8.5),
  R('Термальное копьё','melta','Тяжёлое',10,'1/-/-','2d10+10','Энергетический',12,2,4,['accurate'],40),
  R('Мультимельта «Марс»','melta','Тяжёлое',60,'1/-/-','4d10+5','Энергетический',13,10,4,['blast'],40,'Взрыв (1).'),
  R('Плазменный пистолет «Риза»','plasma','Пистолет',30,'1/2/-','1d10+6','Энергетический',6,10,6,['overheat'],4),
  R('Плазмомёт «Риза»','plasma','Лёгкое',90,'1/2/-','1d10+7','Энергетический',6,40,10,['overheat'],18),
  R('Плазменная пушка «Риза»','plasma','Тяжёлое',120,'1/-/-','2d10+10','Энергетический',8,16,10,['blast','unreliable','overheat'],40,'Взрыв (1).'),
  R('Ручной огнемёт «Мезоа»','flame','Пистолет',10,'1/-/-','1d10+4','Энергетический',2,2,4,['flame'],3.5),
  R('Огнемёт «Мезоа»','flame','Лёгкое',20,'1/-/-','1d10+4','Энергетический',2,6,4,['flame'],6),
  R('Тяжёлый огнемёт «Локк»','flame','Тяжёлое',30,'1/-/-','2d10+4','Энергетический',4,10,4,['flame'],20),
  R('Арбалет','primitive','Лёгкое',30,'1/-/-','1d10','Режущий',0,1,4,['primitive'],3),
  R('Болас','primitive','Метательное',10,'1/-/-','0','Ударный',0,1,0,['inaccurate','snare','primitive'],1.5,'Без числового урона; эффект пут по правилам.'),
  R('Кремнёвый пистолет','primitive','Пистолет',15,'1/-/-','1d10+2','Ударный',0,1,6,['unreliable','inaccurate','primitive'],4),
  R('Лук','primitive','Лёгкое',30,'1/-/-','1d10','Режущий',0,1,1,['reliable','primitive'],2),
  R('Мушкет','primitive','Лёгкое',30,'1/-/-','1d10+2','Ударный',0,1,10,['unreliable','inaccurate','primitive'],7),
  R('Праща','primitive','Лёгкое',15,'1/-/-','1d10-2','Ударный',0,1,2,['primitive'],0.5),
  R('Ручной арбалет','primitive','Пистолет',15,'1/-/-','1d10','Режущий',0,1,2,['primitive'],1),
  R('Гранатомёт «Мезоа»','launcher','Основное',80,'1/-/-','0','Взрывной',0,1,1,[],10,'Урон, ББ и свойства зависят от выбранной гранаты. Заполните профиль боеприпаса перед атакой.'),
  R('Гранатомёт «Восс»','launcher','Основное',60,'1/-/-','0','Взрывной',0,6,2,['inaccurate'],12.5,'Урон, ББ и свойства зависят от выбранной гранаты. Заполните профиль боеприпаса перед атакой.'),
  R('Ракетная установка «Локк»','launcher','Тяжёлое',250,'1/-/-','0','Взрывной',0,1,2,[],12,'Урон, ББ и свойства зависят от выбранной ракеты. Заполните профиль боеприпаса перед атакой.'),
  R('Ракетная установка «Ретоби»','launcher','Тяжёлое',200,'1/-/-','0','Взрывной',0,5,4,[],35,'Урон, ББ и свойства зависят от выбранной ракеты. Заполните профиль боеприпаса перед атакой.'),
  R('Гравитонная пушка','exotic','Основное',30,'1/-/-','0','Энергетический',0,3,4,['blast'],5,'Особый эффект вместо обычного урона; требуется решение ведущего. Взрыв (5).'),
  R('Игольная винтовка','exotic','Основное',180,'1/-/-','1d10','Режущий',0,6,4,['toxic','accurate'],2),
  R('Игольный пистолет','exotic','Пистолет',30,'1/-/-','1d10','Режущий',0,6,2,['toxic','accurate'],1.5),
  R('Крукский лучемёт','exotic','Основное',80,'1/3/-','2d10+5','Энергетический',6,25,8,['scatter'],4),
  R('Круутская винтовка','exotic','Основное',110,'1/2/-','1d10+5','Энергетический',1,6,4,[],6),
  R('Наперстная мельта','exotic','Пистолет',8,'1/-/-','2d10+4','Энергетический',12,1,2,[],0.5),
  R('Наперстный игольник','exotic','Пистолет',8,'1/-/-','1d10','Режущий',0,1,2,['toxic'],0.5),
  R('Наперстный лазер','exotic','Пистолет',8,'1/-/-','1d10+3','Энергетический',7,1,2,['reliable'],0.5),
  R('Наперстный огнемёт','exotic','Пистолет',8,'1/-/-','1d10+4','Энергетический',2,1,2,['flame'],0.5),
  R('Орочье пуляло','exotic','Пистолет',20,'1/3/-','1d10+4','Ударный',0,18,2,['unreliable','inaccurate'],2,'У орков теряет «Ненадёжное».'),
  R('Орочье стреляло','exotic','Основное',60,'1/3/10','1d10+4','Ударный',0,30,2,['unreliable','inaccurate'],4,'У орков теряет «Ненадёжное».'),
  R('Стреломёт','exotic','Пистолет',30,'1/-/-','1d10','Режущий',0,1,2,['toxic'],2.5),
  R('Сюрикенная катапульта','exotic','Основное',60,'1/3/10','1d10+4','Режущий',6,100,4,['reliable'],2.5),
  R('Сюрикенный пистолет','exotic','Пистолет',30,'1/3/5','1d10+2','Ударный',4,40,4,['reliable'],1.2),
  M('Цепной меч гекатской модели','chain','1d10+2','Режущий',2,['tearing','balanced'],6),
  M('Цепной топор','chain','1d10+4','Режущий',2,['tearing'],13),
  M('Топор Омниссии','power','2d10+4','Энергетический',6,['power','unbalanced'],8),
  M('Силовой топор','power','1d10+7','Энергетический',7,['power','unbalanced'],6),
  M('Силовой кулак','power','2d10+СИЛ','Энергетический',9,['power','unwieldy'],13,'Добавляет удвоенный бонус Силы.'),
  M('Силовая булава (высокая мощность)','power','1d10+5','Энергетический',4,['power','shocking'],3.5),
  M('Силовая булава (низкая мощность)','power','1d10+1','Ударный',2,['shocking'],3.5),
  M('Силовой меч','power','1d10+5','Энергетический',5,['power','balanced'],3),
  M('Дробный клинок','exotic','1d10+1','Режущий',7,['power','balanced'],1),
  M('Призрачный меч','exotic','1d10+3','Энергетический',6,['power','balanced'],1),
  M('Поцелуй арлекина','exotic','1d10+8','Режущий',10,['tearing'],1,'Без бонуса Силы.'),
  M('Рубило','exotic','1d10+1','Режущий',2,['unbalanced'],8),
  M('Офицерский тесак','shocking','1d10','Режущий',0,['shocking'],3),
  M('Шоковая перчатка','shocking','1d10','Ударный',0,['shocking'],1.5),
  M('Шоковый посох','shocking','1d5+3','Ударный',0,['shocking'],2),
  M('Боевой молот','primitive','1d10+2','Ударный',1,['primitive'],4.5),
  M('Гроксов кнут','primitive','1d10+3','Режущий',0,['flexible','tearing','primitive'],4),
  M('Двуручное оружие','primitive','2d10','Режущий',0,['primitive','unbalanced'],7,'','Двуручное'),
  M('Дубинка','primitive','1d10','Ударный',0,['primitive'],2),
  M('Импровизированное оружие','primitive','1d10-2','Ударный',0,['primitive','unbalanced']),
  M('Кинжал из зуба кракена','primitive','1d5+1','Режущий',1,['primitive'],0.4),
  M('Копьё','primitive','1d10','Режущий',0,['primitive'],3),
  M('Меч','primitive','1d10','Режущий',0,['primitive','balanced'],3),
  M('Нож','primitive','1d5','Режущий',0,['primitive'],1),
  M('Посох','primitive','1d10','Ударный',0,['primitive','balanced'],3),
  M('Щит','primitive','1d5','Ударный',0,['primitive','defensive'],3),
  ...STORM_WEAPONS,...STORM_GRENADES,...BASE_GRENADES,...BLACK_MARKET_WEAPONS,...TAU_WEAPONS,...BESTIARY_WEAPONS,...ORK_GUIDE_WEAPONS,...ADDITIONAL_THROWABLES,...FAITH_WEAPONS,...FAITH_THROWABLES,...STARS_WEAPONS,...ONLY_WAR_WEAPONS,...ONLY_WAR_THROWABLES,
]);

export function weaponFromBook(entry,id){
  const [single,semi,auto]=entry.rate.split('/').map(n=>n==='-'?0:Number(n));
  const needsProfile=entry.needsAmmoProfile??(entry.family==='launcher'&&!entry.book||entry.name==='Гравитонная пушка');
  const weapon=cleanWeapon({...newWeapon(id,entry.kind),...entry,id,ammo:needsProfile?0:entry.ammoMax,
    mode:single?'single':semi?'semi':'auto',modes:{single:!!single,semi:!!semi,auto:!!auto},shots:{single:1,semi:semi||1,auto:auto||1},
    propertyParameters:{radius:entry.notes?.match(/Взрыв \((\d+)\)/)?.[1]||3,...entry.propertyParameters},
    carried:true,equipped:false,bookTemplate:entry.name,bookFamily:entry.family,
    blade:entry.kind==='melee'&&/меч|топор|клин|тесак|нож|кинжал|копь|рапир|сабл/i.test(entry.name),
    needsAmmoProfile:needsProfile});
  return weapon;
}
