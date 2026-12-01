/** Into the Storm tables 3-2 / 3-17. Special-only effects remain explicit rules. */
export const STORM_AMMUNITION=Object.freeze([
 {id:'stormHowler',name:'Воющая граната',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Радиус 10 м, вой 1к5 раундов: глухота; Выносливость +0 или оглушение до конца воя. Особый эффект применяет ГМ.'},
 {id:'stormTangle',name:'Граната-липучка',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:['blast','snare'],radius:2,weight:0.5,notes:'Гравитационный эффект замедляет и прижимает к земле. Без числового урона.'},
 {id:'stormInferno',name:'Инферно-граната',launchers:['grenade'],throwable:true,damage:'1d10+3',type:'Энергетический',pen:6,traits:['blast','flame'],radius:2,weight:0.5},
 {id:'stormCluster',name:'Кассетный снаряд / ракета',launchers:['rocket','mortar'],damage:'2d10',type:'Взрывной',pen:0,traits:['blast'],radius:4,weight:2,notes:'После основного попадания ещё три точки в 1к10 м по схеме направлений: каждая 2к10 В, Взрыв (2). Дополнительные точки размещает и рассчитывает ГМ.'},
 {id:'stormKinetic',name:'Кинетическая граната',launchers:['grenade'],throwable:true,damage:'1d10',type:'Ударный',pen:0,traits:['blast'],radius:2,weight:0.5,notes:'Урон 1к10 У указан в описании. Поражённые проходят Силу или Ловкость +0, иначе сбиты с ног; проверку проводит ГМ.'},
 {id:'stormBloodfire',name:'Граната «Кровавое пламя»',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Газ, радиус 10 м. Выносливость −10, иначе 1к10+3 урона со свойством Отравленное без БВ; респиратор/герметичная броня +20. Особый эффект применяет ГМ.'},
 {id:'stormStun',name:'Оглушающая газовая граната',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Радиус 10 м: Выносливость +10, иначе оглушение на число степеней провала раундов. Респиратор/герметичная броня +20. Особый эффект применяет ГМ.'},
 {id:'stormIllumination',name:'Осветительный снаряд / граната',launchers:['grenade','mortar'],damage:'0',type:'Энергетический',pen:0,traits:[],weight:1,notes:'Только запуск, не метание. Освещает область примерно минуту; ослепление и применение против цели определяет ГМ.'},
 {id:'stormMinefield',name:'Постановщик минных полей',launchers:['rocket','mortar'],damage:'2d10',type:'Взрывной',pen:1,traits:['blast'],radius:1,weight:2,notes:'Расставляет мины; взрыв при наступании, не сразу при попадании. Размещение и срабатывание определяет ГМ.'},
 {id:'stormChoke',name:'Удушающая граната',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Радиус 10 м: Выносливость +0, усталость за каждую степень провала; при провале более чем на 5 степеней — удушье. Особый эффект применяет ГМ.'},
 {id:'stormEMP',name:'ЭМИ-граната',launchers:[],throwable:true,damage:'0',type:'Энергетический',pen:1,traits:['blast'],radius:2,weight:0.5,notes:'Электронные устройства отключаются на 1к5 раундов. При прямом взрыве на машине — особое критическое попадание по описанию. Числовой урон не задан; эффект применяет ГМ.'},
 {id:'stormPoison',name:'Ядовитая граната',launchers:['grenade'],throwable:true,damage:'0',type:'Ударный',pen:0,traits:[],weight:0.5,notes:'Газ, радиус 10 м: Выносливость −10, иначе 2к10+4 урона со свойством Отравленное без брони и БВ. Респиратор/герметичная броня +20. Особый эффект применяет ГМ.'},
 {id:'orkStink',name:'Бомба-вонючка',launchers:[],throwable:true,damage:'0',type:'Ударный',pen:0,traits:['smoking'],weight:1.5,notes:'Радиус 10 м: Выносливость −20 или 1к5 раундов рвоты без действий; даже при успехе −10 ко всем тестам. Респиратор/герметичная броня +20. Не действует на орков и лишённых обоняния. Особый эффект применяет ГМ.'},
 {id:'orkStikk',name:'Бомба-колотушка',launchers:[],throwable:true,damage:'2d10+5',type:'Взрывной',pen:2,traits:['blast'],radius:1,weight:1},
 {id:'orkBoom',name:'Взрывной сквиг',launchers:[],throwable:true,damage:'2d10',type:'Режущий',pen:0,traits:['blast'],radius:2,weight:1},
 {id:'orkSquig',name:'Сквигобомба',launchers:[],throwable:true,damage:'4d10+5',type:'Взрывной',pen:0,traits:['blast','accurate'],weight:5,notes:'Дальность 3к10 м, радиус Взрыва 1к5 — определите бросками перед применением и укажите в карточке. Тип урона отсутствует в русской таблице; выберите с ГМ перед атакой.',needsDamageType:true,randomProfile:true}
].map(a=>Object.freeze({...a,book:'Сквозь шторм'})));
export const STORM_GRENADES=STORM_AMMUNITION.filter(a=>a.throwable).map(a=>({
 name:a.name,family:a.id.startsWith('ork')?'ork':'grenade',book:'Сквозь шторм',bookTable:'3-2 / 3-17',
 kind:'ranged',weaponClass:'Метательное',range:1,rangeMultiplier:a.randomProfile?0:3,rate:'1/-/-',damage:a.damage,
 damageType:a.type,penetration:a.pen,ammoMax:1,reload:0,traits:a.traits,weight:a.weight,
 notes:[a.radius?`Взрыв (${a.radius}).`:'',a.notes||''].filter(Boolean).join(' '),needsDamageType:!!a.needsDamageType,
 randomProfile:!!a.randomProfile,grenade:true,grenadeAmmoId:a.id
}));
