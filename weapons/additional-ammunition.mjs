/** Grenades and ammunition from «Чёрные рынки» (tables 2-11, 2-15) and
 * «Руководство по персонажам-тау» (table 1-4). */
const grenade=(id,name,damage,type,pen,traits,weight,notes='',extra={})=>({id,name,damage,type,pen,traits,weight,notes,throwable:true,launchers:['grenade'],book:'Чёрные рынки RU 1.03',table:'2-11',...extra});
export const ADDITIONAL_AMMUNITION=Object.freeze([
  grenade('blackMicroKrak','Микрограната (Крак)','2d10+2','Взрывной',5,[],0.5/12,'Бросок пригоршни считается короткой очередью до 4 гранат. В таблице масса одного контейнера на 12 гранат — 0,5 кг.',{rate:'1/4/-',ammoMax:12,containerWeight:0.5}),
  grenade('blackMicroFrag','Микрограната (Фраг)','2d10','Взрывной',0,['blast'],0.5/12,'Взрыв (2). Бросок пригоршни считается короткой очередью до 4 гранат; контейнер на 12 весит 0,5 кг.',{radius:2,rate:'1/4/-',ammoMax:12,containerWeight:0.5}),
  grenade('blackWebGrenade','Паутинная граната','0','Ударный',0,['blast','snare'],1,'Взрыв (4). Числового урона нет.',{radius:4}),
  {id:'blackWebRocket',name:'Паутинная ракета',damage:'0',type:'Ударный',pen:0,traits:['blast','snare'],radius:6,weight:2,launchers:['rocket'],notes:'Взрыв (6). Числового урона нет.',book:'Чёрные рынки RU 1.03',table:'2-11'},
  grenade('blackFearGrenade','Пугающая граната','0','Ударный',0,[],1,'Токсин и страх; герметичная броня или дыхательная защита могут сделать цель невосприимчивой. Примените описание книги.'),
  grenade('blackRadGrenade','Рад-граната','1d10','Энергетический',0,['blast'],1,'Взрыв (10). Получившая воздействие цель проходит Выносливость −20 или получает 2к10 урона Выносливости.',{radius:10}),
  grenade('blackEtherFlash','Эфирная вспышка','1d10+6','Энергетический',0,['blast'],1,'Взрыв (4). Дополнительное действие варп-вспышки — по описанию книги.',{radius:4}),
  {id:'tauPhotonGrenade',name:'Фотонная граната тау',damage:'0',type:'Энергетический',pen:0,traits:['blast'],radius:12,weight:0.5,throwable:true,launchers:[],notes:'Взрыв (12). Ослабление и ослепление по описанию на стр. 27; числовой урон не указан.',book:'Руководство по персонажам-тау RU 1.03',table:'1-4'},
  {id:'tauKrootSniperRounds',name:'Снайперские патроны круутов',weight:0.1,launchers:[],specialRounds:true,applies:'Круутская винтовка',notes:'Меняют режим на 1/-/-, урон на 1к10+7 Э, ББ на 5, магазин на 1; оружие получает «Точное».',book:'Руководство по персонажам-тау RU 1.03',table:'1-3'},
  ...[
    ['blackScreamingShurikens','Вопящие сюрикены','Эльдарское сюрикенное оружие','Особый пугающий звук и действие по описанию книги.'],
    ['blackGasRounds','Газовые патроны','Оружие с подходящим профилем газа','Результат зависит от вида газа; выберите его по описанию книги.'],
    ['blackIncendiaryRounds','Зажигательные патроны','Стабберное оружие','Урон становится энергетическим.'],
    ['blackMicroExplosiveNeedles','Микровзрывные иглы','Стреломёты и игольное оружие','Снимают Отравленное, добавляют Разрывающее и +4 к урону; тип урона становится взрывным.'],
    ['blackModifiedBolts','Модифицированные болты','Дробовики','1к10+5 В, ББ 4, Разрывающее, дальность +30 м; теряет Разброс, становится Ненадёжным либо теряет Надёжное.'],
    ['blackMonoDarts','Монодротики','Дробовики','Дальность +10%, ББ 2.'],
    ['blackPoisonMonoDarts','Монодротики (Отравленные)','Дробовики','Дальность +10%, ББ 2, Отравленное.'],
    ['blackShockRounds','Оглушающие патроны','Дробовики','Теряет Разброс, получает Шоковое.'],
    ['blackSlugs','Пули для дробовика','Дробовики','+1 к урону, +2 ББ, теряет Разброс.'],
    ['blackToxicPromethium','Токсичный прометий','Огнемёты','Добавляет Отравленное.'],
    ['blackFuzeline','Фузелиновые патроны','Стабберное оружие','Урон становится взрывным; +0 пистолетам, +1 лёгкому и +3 тяжёлому оружию.'],
  ].map(([id,name,applies,notes])=>({id,name,applies,notes,weight:null,launchers:[],specialRounds:true,book:'Чёрные рынки RU 1.03',table:'2-15'})),
].map(Object.freeze));

export const ADDITIONAL_THROWABLES=Object.freeze(ADDITIONAL_AMMUNITION.filter(a=>a.throwable).map(a=>Object.freeze({
  name:a.name,family:'grenade',book:a.book,bookTable:a.table,kind:'ranged',weaponClass:'Метательное',range:1,rangeMultiplier:3,
  rate:a.rate||'1/-/-',damage:a.damage,damageType:a.type,penetration:a.pen,ammoMax:a.ammoMax||1,reload:0,
  traits:a.traits,weight:a.containerWeight??a.weight,notes:[a.radius?`Взрыв (${a.radius}).`:'',a.notes].filter(Boolean).join(' '),grenade:true,grenadeAmmoId:a.id,
})));
