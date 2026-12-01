/** Character sheet identities are presentation-only and must never alter actor mechanics. */
const PORTRAITS='systems/koronus/character/assets/career-portraits/';
const CAREERS=Object.freeze({
  'Вольный торговец':'rogue-trader',
  'Архимилитант':'arch-militant',
  'Пустотный волк':'void-master',
  'Эксплоратор':'explorator',
  'Миссионер':'missionary',
  'Сенешаль':'seneschal',
  'Навигатор':'navigator',
  'Великий астропат':'astropath',
  'Орксар':'ork',
  'Чудила':'weirdboy',
  'Круут-наёмник':'kroot',
  'Воин Огня тау':'tau',
});
const GOTHIC_CAREERS=Object.freeze({
  'Вольный торговец':{brand:'ДИНАСТИЯ КОРОНУСА',subtitle:'ПАТЕНТ НА ВЛАСТЬ · ЛИЧНОЕ ДОСЬЕ',heading:'ВОЛЬНЫЙ ТОРГОВЕЦ',tagline:'ВЛАСТЬ ЗА ПРЕДЕЛАМИ ЗВЁЗД',footer:'ВОЛЬНЫЙ ТОРГОВЕЦ · ДИНАСТИЯ',glyph:'✠',icon:'fa-solid fa-crown'},
  'Архимилитант':{brand:'АРСЕНАЛ ДИНАСТИИ',subtitle:'ТАКТИКА · ДОБЛЕСТЬ · ОРУЖИЕ',heading:'АРХИМИЛИТАНТ',tagline:'ЩИТ И МЕЧ ДИНАСТИИ',footer:'АРХИМИЛИТАНТ · ВОЕННЫЙ АРХИВ',glyph:'⚔',icon:'fa-solid fa-shield-halved'},
  'Пустотный волк':{brand:'КОРАБЕЛЬНЫЙ ФЛОТ',subtitle:'НАВИГАЦИЯ · ПОЛЁТ · БОЙ',heading:'ПУСТОТНЫЙ ВОЛК',tagline:'ПОВЕЛИТЕЛЬ ПУСТОТЫ',footer:'ПУСТОТНЫЙ ВОЛК · ЗВЁЗДНЫЙ ФЛОТ',glyph:'✦',icon:'fa-solid fa-compass'},
  'Эксплоратор':{brand:'КУЛЬТ МЕХАНИКУС',subtitle:'БИНАРНЫЙ КОД · СВЯТОЙ МЕХАНИЗМ',heading:'ЭКСПЛОРАТОР',tagline:'СЛУГА ОМНИССИИ',footer:'ЭКСПЛОРАТОР · КУЛЬТ МАШИНЫ',glyph:'⚙',icon:'fa-solid fa-gear'},
  'Миссионер':{brand:'СВЯТОЕ ПИСАНИЕ',subtitle:'ВЕРА · ПЛАМЯ · ОБРАЩЕНИЕ',heading:'МИССИОНЕР',tagline:'ГОЛОС ИМПЕРАТОРА',footer:'МИССИОНЕР · ИМПЕРСКИЙ КУЛЬТ',glyph:'✝',icon:'fa-solid fa-sun'},
  'Сенешаль':{brand:'ТАЙНАЯ КАНЦЕЛЯРИЯ',subtitle:'ИНТРИГИ · СВЯЗИ · РАЗВЕДКА',heading:'СЕНЕШАЛЬ',tagline:'ХРАНИТЕЛЬ ТАЙН',footer:'СЕНЕШАЛЬ · ТАЙНЫ ДИНАСТИИ',glyph:'❖',icon:'fa-solid fa-key'},
  'Навигатор':{brand:'ДОМ НАВИС НОБИЛИТЕ',subtitle:'ТРЕТИЙ ГЛАЗ · ПУТИ ВАРПА',heading:'НАВИГАТОР',tagline:'ВИДЯЩИЙ ПУТИ ВАРПА',footer:'НАВИГАТОР · НАВИС НОБИЛИТЕ',glyph:'◈',icon:'fa-solid fa-eye'},
  'Великий астропат':{brand:'АСТРОТЕЛЕПАТИКА',subtitle:'ДУША · ВАРП · ВОЛЯ',heading:'ВЕЛИКИЙ АСТРОПАТ',tagline:'ГОЛОС ЧЕРЕЗ ПУСТОТУ',footer:'АСТРОПАТ · ГЛАС АСТРОНОМИКОНА',glyph:'✧',icon:'fa-solid fa-star'},
});
const WEIRDBOY=Object.freeze({brand:'ОРКИ КОРОНУСА',subtitle:'ВОЙНА! · ГРОМООТВОД · ГОЛОВОТРЯСКИ',heading:'ЛИСТ ЧУДИЛЫ',tagline:'СИЛА ВОЙНЫ!',footer:'ОРКИ КОРОНУСА · ЧУДИЛА',glyph:'ϟ',icon:'fa-solid fa-bolt'});
const THEMES=Object.freeze({
  gothic:{id:'gothic',brand:'ГАЛАКТИЧЕСКАЯ ВОЙНА',subtitle:'ПРОСТОР КОРОНУСА · ЛИЧНОЕ ДОСЬЕ',heading:'ЛИСТ ПЕРСОНАЖА',tagline:'СЛУГА ИМПЕРИУМА',footer:'ИМПЕРИУМ · ГАЛАКТИЧЕСКАЯ ВОЙНА',footerNote:'Основной лист · единые данные персонажа',glyph:'✠',icon:'fa-solid fa-crown',placeholder:'systems/koronus/character/assets/captain-placeholder.webp'},
  ork:{id:'ork',brand:'ОРКИ КОРОНУСА',subtitle:'КЛАН · ТРОФЕИ · ДРАКА',heading:'ЛИСТ ОРКСАРА',tagline:'СИЛА КЛАНА',footer:'ОРКИ КОРОНУСА · КЛАН',footerNote:'Основной лист · единые данные персонажа',glyph:'✖',icon:'fa-solid fa-skull',placeholder:`${PORTRAITS}ork.webp`},
  kroot:{id:'kroot',brand:'КРУУТСКИЙ РОД',subtitle:'ОХОТА · КОНТРАКТ · ТРОФЕИ',heading:'ЛИСТ НАЁМНИКА',tagline:'ПУТЬ ОХОТНИКА',footer:'КРУУТСКИЙ РОД · ОХОТА',footerNote:'Основной лист · единые данные персонажа',glyph:'✦',icon:'fa-solid fa-feather',placeholder:`${PORTRAITS}kroot.webp`},
  tau:{id:'tau',brand:'ИМПЕРИЯ ТАУ',subtitle:'КАСТА ОГНЯ · ЛИЧНОЕ ДОСЬЕ',heading:'ЛИСТ ВОИНА ОГНЯ',tagline:'ВО ИМЯ ВЫСШЕГО БЛАГА',footer:'ИМПЕРИЯ ТАУ · КАСТА ОГНЯ',footerNote:'Основной лист · единые данные персонажа',glyph:'◆',icon:'fa-solid fa-circle-nodes',placeholder:`${PORTRAITS}tau.webp`},
});
export function characterSheetTheme(career=''){
  const id=['Орксар','Чудила'].includes(career)?'ork':career==='Круут-наёмник'?'kroot':career==='Воин Огня тау'?'tau':'gothic';
  const slug=CAREERS[career]||'';
  return {...THEMES[id],...(id==='gothic'?GOTHIC_CAREERS[career]||{}:{}),...(career==='Чудила'?WEIRDBOY:{}),...(slug&&id==='gothic'?{placeholder:`${PORTRAITS}${slug}.webp`}:{}),career:slug};
}
/** Recognise the system's own generic placeholders without replacing user-selected portraits. */
export function displayedCharacterPortrait(img,theme){
  const path=String(img||'');
  const generic=!path||path.includes('mystery-man')||path.includes('icons/svg')
    ||/^systems\/koronus\/character\/assets\/(?:captain-placeholder\.webp|(?:ork|kroot|tau)-placeholder\.(?:svg|webp)|career-portraits\/[\w-]+\.webp)(?:\?.*)?$/i.test(path);
  return generic?theme.placeholder:path;
}
