/** Only War RU 1.05: гранаты и мины (базовая, таблица 6-10), гранаты «Молота Императора» (3-10),
 * снаряды «Щита Человечества» (3-16). 0.127.0. Гранаты с тем же названием, что в Rogue Trader, не дублируются.
 * В Only War «мины» — это снаряды для миномёта (launchers:['mortar']). */
const g=(book,table)=>(id,name,damage,type,pen,traits,weight,notes,extra={})=>({id,name,damage,type,pen,traits,weight,notes,throwable:true,launchers:['grenade'],book,table,...extra});
const s=(book,table,launchers)=>(id,name,damage,type,pen,traits,weight,notes,extra={})=>({id,name,damage,type,pen,traits,weight,notes,launchers,book,table,...extra});
const conc=x=>`Оглушающее (${x}) — применяет ведущий.`;
const OWG=g('Only War','6-10'),HG=g('Only War: Молот Императора','3-10');
const OWM=s('Only War','6-10',['mortar']);
const LONG=s('Only War: Щит Человечества','3-16',['longshot']);
const HM=s('Only War: Щит Человечества','3-16',['heavyMortar']);
export const ONLY_WAR_AMMUNITION=Object.freeze([
 // 0.131.0: особые патроны (выбираются при перезарядке обычного оружия). Остальные патроны Only War совпадают с Rogue Trader.
 {id:'owPoisonArrows',name:'Отравленные стрелы',availability:'Скудные',applies:'Луки, арбалеты, духовые трубки и иное низкотехнологичное стрелковое оружие',notes:'Отравленное (2). При изготовлении и ношении можно отравиться самому (ведущий).',weight:null,launchers:[],specialRounds:true,book:'Only War: Молот Императора',table:'3-17'},
 OWG('owFireGrenade','Огненная граната','1d10+3','Энергетический',6,['blast','flame'],0.5,'Взрыв (3). Доступность: Распространённая.',{radius:3}),
 HG('owIronbane','Граната «Железоточец»','2d10','Энергетический',5,['blast'],0.5,'Взрыв (2). Коррозийное: броня зоны теряет 1к10 очков (применяет ведущий). Доступность: Очень редкая.',{radius:2}),
 HG('owMaccabian','Маккавейская фраг-граната','2d10+1','Взрывной',0,['blast','sanctified'],0.5,'Взрыв (3). Доступность: Редкая.',{radius:3}),
 HG('owPipeBomb','Трубный заряд','3d10','Взрывной',0,['blast'],1,'Взрыв (4). Самодельная граната. Доступность: Скудная.',{radius:4}),
 OWM('owHerbicideMine','Гербицидная мина','3d10','Энергетический',0,['blast'],1,'Взрыв (5). Наносит урон только растениям. Доступность: Редкая.',{radius:5}),
 OWM('owBlindMine','Ослепляющая мина','0','Энергетический',0,['smoking'],1,'Дымовое (6): облако мешает любому обнаружению. Доступность: Редкая.'),
 OWM('owFragMine','Фраг-мина','2d10','Взрывной',3,['blast'],1,'Взрыв (5). Доступность: Обычная.',{radius:5}),
 OWM('owPhotonMine','Фотонная мина','0','Энергетический',0,['blast'],1,'Взрыв (12): ослепляющая вспышка, урона нет (как фотонная граната). Доступность: Редкая.',{radius:12}),
 OWM('owClusterMine','Кассетная мина','1d10+3','Взрывной',0,['blast'],1,'Взрыв (7). Доступность: Очень редкая.',{radius:7}),
 OWM('owSmokeMine','Дымовая мина','0','Ударный',0,['smoking'],1,'Дымовое (9): мешает только зрительному обнаружению. Доступность: Скудная.'),
 LONG('owMk16AP','Бронебойные пули Mk XVI','1d10+3','Ударный',4,['proven'],0,'Проверенное (4). Бритвенной остроты: при 3+ ступенях успеха ББ удваивается (применяет ведущий). Пачка 5 шт. Доступность: Очень редкие.',{propertyParameters:{proven:4}}),
 LONG('owMk16Blind','Ослепляющие пули Mk XVI','0','Энергетический',0,['blast','smoking'],0,'Взрыв (5): ослепляющее облако (см. описание книги). Пачка 5 шт. Доступность: Очень редкие.',{radius:5}),
 LONG('owMk16Frag','Разрывные пули Mk XVI','2d10','Взрывной',0,['blast'],0,'Взрыв (2). Пачка 5 шт. Доступность: Очень редкие.',{radius:2}),
 LONG('owMk16Toxic','Токсичные пули Mk XVI','1d10+1','Ударный',2,['blast','toxic'],0,'Взрыв (1). Отравленное (2). Коррозийное (применяет ведущий). Дальность вдвое меньше, «Точное» не действует. Пачка 5 шт. Доступность: Чрезвычайно редкие.',{radius:1}),
 HM('owSiegeShell','Осадный снаряд','2d10+6','Взрывной',10,['blast'],3,`Взрыв (3). ${conc(2)} По зданиям и укреплениям: +2к10 урона, ББ 20. Доступность: Очень редкий.`,{radius:3}),
 HM('owInfernusShell','Тяжёлая мина «Инфернус»','2d10+4','Энергетический',2,['blast','flame'],3,'Взрыв (8). Доступность: Редкий.',{radius:8}),
 HM('owHeavyFrag','Тяжёлая фраг-мина','3d10','Взрывной',5,['blast'],3,`Взрыв (8). ${conc(3)} Доступность: Обычная.`,{radius:8}),
 HM('owHeavyMinefield','Тяжёлый постановщик минных полей','2d10','Взрывной',1,['blast'],3,'Взрыв (1): рассыпает мины по площади (применяет ведущий). Доступность: Редкий.',{radius:1}),
].map(Object.freeze));
export const ONLY_WAR_THROWABLES=Object.freeze(ONLY_WAR_AMMUNITION.filter(a=>a.throwable).map(a=>Object.freeze({
 name:a.name,family:'grenade',book:a.book,bookTable:a.table,kind:'ranged',weaponClass:'Метательное',range:1,rangeMultiplier:3,
 rate:'1/-/-',damage:a.damage,damageType:a.type,penetration:a.pen,ammoMax:1,reload:0,
 traits:a.traits,weight:a.weight,notes:a.notes,grenade:true,grenadeAmmoId:a.id,
})));
