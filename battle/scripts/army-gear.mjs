// Снаряжение и улучшения отрядов армий: каталог и особенности, которые они дают.
// Правила записаны с ведущим (таблица «Коронус — снаряжение пехоты», вкладки «Правила» и «Особенности»).
// Отряд = оружие + броня + снаряжение + улучшения. Снаряжение дешёвое, улучшения дорогие;
// у отряда династии не больше одного улучшения, у орков — без ограничений.

export const INFANTRY = Object.freeze(['lightInfantry', 'infantry', 'heavyInfantry']);
const ALL = null; // доступно всем типам отрядов
const VEH = Object.freeze(['lightVehicle', 'mediumTank', 'heavyTank', 'artillery']);

/** kind: gear — снаряжение, upgrade — улучшение, implant — имплант (идёт как снаряжение). */
// Цены каталога ×3 к записанным (своё правило 0.100.0: в масштабе шаблонов 10/20 и техники 100+).
export const GEAR_PRICE_SCALE = 3;
const item = (id, name, kind, price, group, extra = {}) => Object.freeze({
  id, name, kind, price: price * GEAR_PRICE_SCALE, group, aliases: [], kinds: INFANTRY, ...extra,
});

export const ARMY_GEAR = Object.freeze([
  // --- Невидимость: каждый маскирующий предмет +1 уровень (предел 6). ---
  item('synthskin', 'Комбинезон из синтекожи', 'gear', 3, 'stealth', { stealth: 1, suit: true, aliases: ['синтекожа'] }),
  item('nightCloak', 'Ночной плащ', 'gear', 2, 'stealth', { stealth: 1 }),
  item('chameleoline', 'Хамелеолиновый плащ', 'gear', 4, 'stealth', { stealth: 1, aliases: ['хамелеолин'] }),
  item('holosuit', 'Голокостюм', 'gear', 5, 'stealth', { stealth: 1, suit: true }),
  item('stummer', 'Молчун', 'gear', 1, 'stealth', { stealthBoost: 1 }),
  item('nightShroud', 'Ночной покров', 'upgrade', 12, 'stealth', { stealthBoost: 1 }),
  // --- Защита от газа: на отряд только один вариант. ---
  item('filterPlugs', 'Фильтры-затычки', 'gear', 1, 'gas', { gas: 'plugs' }),
  item('respirator', 'Респиратор или противогаз', 'gear', 2, 'gas', { gas: 'charges', gasCharges: 5, aliases: ['респиратор', 'противогаз'] }),
  item('rebreather', 'Дыхательный аппарат', 'gear', 4, 'gas', { gas: 'immune' }),
  item('emergencyKit', 'Корабельный аварийный набор', 'gear', 3, 'gas', { gas: 'immune', damage: -3, aliases: ['аварийный набор'] }),
  item('detox', 'Детокс', 'gear', 2, 'gas', { gas: 'detox' }),
  item('bionicLungs', 'Бионическая дыхательная система', 'implant', 4, 'gas', { gas: 'charges', gasCharges: 5, move: 1 }),
  item('lungFilter', 'Лёгочный фильтр', 'implant', 6, 'gas', { gas: 'immune', move: 1 }),
  item('sealedHull', 'Герметичный корпус', 'upgrade', 12, 'gas', { gas: 'immune', kinds: ALL }),
  // --- Обнаружение и разведка. ---
  item('auspex', 'Ауспик или сканер', 'gear', 3, 'detect', { detect: 1, sense: 'scanner', aliases: ['ауспик', 'сканер'] }),
  item('auspexLocke', 'Ауспик «Локк»', 'gear', 5, 'detect', { detect: 2, sense: 'scanner', aliases: ['ауспик локк', 'локк'] }),
  item('magnocle', 'Магнокль', 'gear', 2, 'detect', { mark: 'mark' }),
  item('predatorVisor', 'Визор хищника', 'gear', 3, 'detect', { detect: 1, sense: 'goggles' }),
  item('photoVisor', 'Фотовизор или фотолинзы', 'gear', 3, 'detect', { detect: 1, sense: 'goggles', flashImmune: true, aliases: ['фотовизор', 'фотолинзы'] }),
  item('blacksunFilter', 'Черносолнечный фильтр', 'gear', 3, 'detect', { detect: 1, sense: 'goggles', flashImmune: true }),
  item('aetherGoggles', 'Эфирные хрустальные очки', 'gear', 6, 'detect', { detect: 2, sense: 'goggles', ignoreCover: true, aliases: ['эфирные очки'] }),
  item('servoSkull', 'Сервочереп', 'gear', 4, 'detect', { scout: 'skull' }),
  item('huntingHawk', 'Ловчий ястреб', 'gear', 6, 'detect', { scout: 'hawk' }),
  item('trackingDevice', 'Прибор слежения', 'upgrade', 8, 'detect', { detectBonus: 1, tauModule: true, kinds: ALL }),
  item('targetLock', 'Датчик захвата цели', 'upgrade', 12, 'detect', { detectBonus: 1, tauModule: true, armorPierce: 2, kinds: ALL }),
  item('earlyWarning', 'Система раннего предупреждения', 'upgrade', 12, 'detect', { detectBonus: 1, tauModule: true, armor: 1, kinds: ALL }),
  // --- Медицина и ремонт. Сумки и комбиинструмент взаимоисключающие. ---
  item('medkit', 'Медицинская сумка', 'gear', 2, 'medical', { heal: 10, medical: true, aliases: ['медсумка', 'аптечка'] }),
  item('medkitPlus', 'Улучшенная медицинская сумка', 'gear', 6, 'medical', { heal: 20, medical: true, aliases: ['медицинская сумка (улучшенная)', 'улучшенная медсумка'] }),
  item('combiTool', 'Комбиинструмент', 'gear', 2, 'medical', { repair: 10, medical: true, kinds: ALL }),
  item('diagnostor', 'Диагностор', 'gear', 3, 'medical', { healMult: 1.5, kinds: ALL }),
  item('injector', 'Инъектор', 'gear', 2, 'medical', { injector: true }),
  // --- Связь и командование. Бусина и вещатель взаимоисключающие. ---
  item('voxBead', 'Вокс-бусина', 'gear', 3, 'command', { quality: 10, vox: true, kinds: ALL }),
  item('voxCaster', 'Вокс-вещатель', 'gear', 5, 'command', { quality: 15, vox: true, kinds: ALL }),
  item('chrono', 'Хроно', 'gear', 2, 'command', { markBoost: 1, kinds: ALL }),
  item('banner', 'Полковое знамя', 'gear', 6, 'command', { banner: true, aliases: ['знамя'] }),
  // --- Мобильность (высоты поля боя). ---
  item('jumpPack', 'Прыжковый ранец', 'gear', 5, 'mobility', { jump: 3, aliases: ['ранец', 'прыжковые ранцы'] }),
  item('gravChute', 'Гравишют', 'gear', 3, 'mobility', { gravChute: true }),
  item('grapnel', 'Кошка', 'gear', 2, 'mobility', { climb: true, aliases: ['абордажная кошка'] }),
  item('belay', 'Страховка', 'gear', 1, 'mobility', { belay: true }),
  // --- Броня: броня отряда пехоты = ровно значение брони (как в книге). Одна броня на отряд. ---
  item('armorPrimitive', 'Примитивная броня', 'gear', 1, 'armor', { factions: ['orks', 'chaos'], armorValue: 1, aliases: ['шкуры', 'кожаная броня'] }),
  item('armorFlak', 'Флак-броня', 'gear', 8 / 3, 'armor', { armorValue: 4, aliases: ['гвардейская броня', 'флак'] }),
  item('armorMesh', 'Сетчатая броня', 'gear', 11 / 3, 'armor', { armorValue: 4, light: true }),
  item('armorCarapace', 'Панцирная броня', 'gear', 16 / 3, 'armor', { armorValue: 6, aliases: ['карапас'] }),
  item('armorHeavyCarapace', 'Тяжёлая панцирная броня', 'gear', 22 / 3, 'armor', { armorValue: 7, move: -1 }),
  item('armorPower', 'Силовая броня', 'gear', 34 / 3, 'armor', { factions: ['imperial', 'chaos'], armorValue: 8, sealed: true, detect: 1, sense: 'goggles' }),
  item('armorTerminator', 'Терминаторская броня', 'gear', 17, 'armor', { factions: ['imperial', 'chaos'], armorValue: 10, sealed: true, move: -1, unstoppable: true }),
  item('armorVoid', 'Пустотный костюм', 'gear', 3, 'armor', { armorValue: 2, sealed: true, climate: true }),
  item('armorSelenite', 'Пустотный костюм «Селенит»', 'gear', 5, 'armor', { armorValue: 3, sealed: true, climate: true, aliases: ['селенит'] }),
  item('armorFireWarrior', 'Броня огненного воина', 'gear', 6, 'armor', { armorValue: 5 }),
  item('armorStealthTau', 'Разведброня тау', 'gear', 10, 'armor', { armorValue: 4, stealthBase: 4, aliases: ['xv25', 'невидимка'] }),
  item('armorAspect', 'Сетчатая броня аспекта', 'gear', 7, 'armor', { armorValue: 5, light: true }),
  item('armorGhost', 'Призрачная броня', 'gear', 7, 'armor', { armorValue: 4, light: true, firstHitReduce: 2 }),
  item('armorVotann', 'Пустотная броня Вотанна', 'gear', 8, 'armor', { armorValue: 6, sealed: true }),
  item('armorOrk', 'Ржавая броня', 'gear', 3, 'armor', { factions: ['orks'], armorValue: 4, aliases: ['тяжёлые доспехи'] }),
  item('armorMega', 'Мега-броня', 'gear', 12, 'armor', { factions: ['orks'], armorValue: 8, move: -1, meleeBonus: 1 }),
  // --- Щиты: кнопка «Поднять щиты» — одностороннее укрытие спереди. ---
  item('battleShield', 'Боевой щит', 'gear', 3, 'shield', { shield: 1, aliases: ['щит'] }),
  item('assaultShield', 'Штурмовой щит', 'gear', 6, 'shield', { shield: 2, shieldMove: -1 }),
  // --- Силовые поля (по книге): d100 ≤ номинала — атака блокирована; ≤ порога качества — перегрузка до конца боя. ---
  item('refractor', 'Отражающее поле', 'gear', 8, 'field', { field: 30, aliases: ['преломляющее поле'] }),
  item('conversionField', 'Преобразующее поле', 'gear', 10, 'field', { field: 50, aliases: ['конверсионное поле'] }),
  item('displacerField', 'Поле переноса', 'gear', 12, 'field', { field: 55, displace: true, aliases: ['сдвиговое поле'] }),
  item('eldarField', 'Эльдарское защитное поле', 'gear', 16, 'field', { field: 75 }),
  item('holoField', 'Голографическое поле', 'gear', 8, 'stealth', { stealth: 1 }),
  // --- Качество оружия (одно на отряд). Обычное — без предмета. ---
  item('weaponPoor', 'Плохое качество оружия', 'gear', 0, 'quality', { weaponQuality: 'poor', kinds: ALL, aliases: ['плохое качество'] }),
  item('weaponGood', 'Хорошее качество оружия', 'gear', 4, 'quality', { weaponQuality: 'good', kinds: ALL, aliases: ['хорошее качество'] }),
  item('weaponBest', 'Лучшее качество оружия', 'gear', 10, 'quality', { weaponQuality: 'best', kinds: ALL, aliases: ['лучшее качество', 'мастерская работа'] }),
  // Своё правило: только элитным (метку ставит ведущий). d12, «Надёжное», +2 урона, +1 пробивание.
  item('weaponRelic', 'Реликтовое качество оружия', 'gear', 20, 'quality', { weaponQuality: 'relic', eliteOnly: true, kinds: ALL, aliases: ['реликтовое качество', 'реликвия', 'высшее качество'] }),
  // --- Модификации оружия (до 2 на отряд). ---
  item('modScope', 'Оптический прицел', 'gear', 3, 'weaponMod', { wmod: 'scope', aliases: ['прицел'] }),
  item('modCollimator', 'Коллиматор', 'gear', 2, 'weaponMod', { wmod: 'collimator', aliases: ['красная точка', 'коллиматор (красная точка)'] }),
  item('modBayonet', 'Штык', 'gear', 1, 'weaponMod', { wmod: 'bayonet' }),
  item('modMag', 'Удлинённый магазин', 'gear', 2, 'weaponMod', { wmod: 'mag', aliases: ['барабан', 'удлинённый магазин / барабан'] }),
  item('modUnderbarrel', 'Подствольный гранатомёт', 'gear', 4, 'weaponMod', { wmod: 'underbarrel', aliases: ['подствольник'] }),
  item('modDesignator', 'Лазерный целеуказатель', 'gear', 3, 'weaponMod', { wmod: 'designator', mark: 'mark', markBoost: 1, aliases: ['целеуказатель'] }),
  item('modGyro', 'Гиростабилизатор', 'gear', 4, 'weaponMod', { wmod: 'gyro', antiHeavy: true, kinds: ALL }),
  item('modMonoedge', 'Монозаточка', 'gear', 3, 'weaponMod', { wmod: 'monoedge', aliases: ['мономолекулярная заточка'] }),
  item('modTwin', 'Спаренные стволы', 'gear', 3, 'weaponMod', { wmod: 'twin', kinds: ALL, aliases: ['спаренное оружие'] }),
  // --- Персонализация (одна на отряд, только ветеранам). ---
  item('personalNamed', 'Именное оружие', 'gear', 3, 'personal', { personal: 'named', moraleMax: 5, kinds: ALL }),
  item('personalLucky', 'Счастливое оружие', 'gear', 3, 'personal', { personal: 'lucky', kinds: ALL, aliases: ['счастливое'] }),
  item('personalNotches', 'Охотничьи зарубки', 'gear', 3, 'personal', { personal: 'notches', kinds: ALL, aliases: ['зарубки'] }),
  item('personalCare', 'Полковой уход', 'gear', 2, 'personal', { personal: 'care', kinds: ALL }),
  // --- Особые боеприпасы (один вид на отряд) и снаряды артиллерии. ---
  item('ammoAP', 'Бронебойные боеприпасы', 'gear', 4, 'ammo', { ammo: 'ap', kinds: ALL }),
  item('ammoDumdum', 'Разрывные боеприпасы', 'gear', 2, 'ammo', { ammo: 'dumdum', aliases: ['дум-дум', 'разрывные пули'] }),
  item('ammoHellfire', 'Хеллфайр', 'gear', 5, 'ammo', { ammo: 'hellfire', kinds: ALL, aliases: ['болты хеллфайр', 'хеллфайр (болты)'] }),
  item('ammoIncendiary', 'Зажигательные боеприпасы', 'gear', 3, 'ammo', { ammo: 'incendiary', kinds: ALL }),
  item('ammoTracer', 'Трассирующие боеприпасы', 'gear', 2, 'ammo', { ammo: 'tracer', kinds: ALL, aliases: ['снайперские боеприпасы', 'трассирующие / снайперские'] }),
  item('shellHE', 'Фугасные снаряды', 'gear', 0, 'shell', { shell: 'he', kinds: ALL }),
  item('shellAP', 'Бронебойные снаряды', 'gear', 3, 'shell', { shell: 'ap', kinds: ALL }),
  item('shellSmoke', 'Дымовые снаряды', 'gear', 2, 'shell', { shell: 'smoke', kinds: ALL }),
  item('shellIncendiary', 'Зажигательные снаряды', 'gear', 3, 'shell', { shell: 'incendiary', kinds: ALL }),
  // --- Гранаты: кнопка «Граната», 1 ОД, дальность 3, по 1 заряду каждого вида за бой. Без рюкзака — один вид. ---
  item('grenFrag', 'Осколочная граната', 'gear', 4, 'grenade', { grenade: { dmg: 0, pen: 0, frag: true }, aliases: ['фраг', 'осколочные гранаты', 'фраг-граната'] }),
  item('grenKrak', 'Крак-граната', 'gear', 7, 'grenade', { grenade: { dmg: 3, pen: 5, vehicle: 2 }, aliases: ['крак', 'крак-гранаты'] }),
  item('grenSmoke', 'Дымовая граната', 'gear', 2, 'grenade', { grenade: { zone: 'smoke', rounds: 2 }, aliases: ['дымовые гранаты'] }),
  item('grenPhoton', 'Фотонная граната', 'gear', 3, 'grenade', { grenade: { flash: true }, aliases: ['вспышка', 'фотонные гранаты'] }),
  item('grenGas', 'Газовая граната', 'gear', 3, 'grenade', { grenade: { zone: 'gas', rounds: 3 }, aliases: ['удушающий газ', 'газовые гранаты'] }),
  item('grenFire', 'Зажигательная граната', 'gear', 3, 'grenade', { grenade: { zone: 'fire', rounds: 2 }, aliases: ['зажигательные гранаты'] }),
  item('grenHallu', 'Галлюциногенная граната', 'gear', 4, 'grenade', { grenade: { morale: 5, gasProtect: true } }),
  item('grenWeb', 'Паутинная граната', 'gear', 4, 'grenade', { grenade: { snare: true } }),
  item('grenStikk', 'Стикбомбы', 'gear', 3, 'grenade', { factions: ['orks'], grenade: { dmg: 0, pen: 0, frag: true, unreliable: true, range: 4 }, aliases: ['стикбомба'] }),
  item('grenPlasma', 'Плазменная граната', 'gear', 7, 'grenade', { grenade: { dmg: 1, pen: 2, frag: true } }),
  item('backpack', 'Рюкзак', 'gear', 1, 'other', { pack: 3, aliases: ['ранец с гранатами'] }),
  // --- Мины и заряды (1 ОД, соседняя клетка; заряды на бой). ---
  item('mineAP', 'Противопехотные мины', 'gear', 3, 'mine', { mine: { zone: 'mineAP', charges: 2 } }),
  item('mineAT', 'Противотанковая мина', 'gear', 4, 'mine', { mine: { zone: 'mineAT', charges: 1 }, aliases: ['противотанковые мины'] }),
  item('meltaBomb', 'Мельта-бомба', 'gear', 4, 'mine', { mine: { strike: 'melta', charges: 1 }, aliases: ['мельта-бомбы'] }),
  item('demoCharge', 'Подрывной заряд', 'gear', 3, 'mine', { mine: { strike: 'demo', charges: 1 }, aliases: ['подрывные заряды'] }),
  item('screamer', 'Крикун', 'gear', 1, 'mine', { mine: { zone: 'screamer', charges: 3 }, aliases: ['мина-сигналка', 'крикун (мина-сигналка)'] }),
  // --- Препараты (1 раз за бой). ---
  item('stimm', 'Стимм', 'gear', 2, 'drug', { drug: 'stimm', aliases: ['стимуляторы'] }),
  item('frenzon', 'Френзон', 'gear', 3, 'drug', { drug: 'frenzon' }),
  item('painkiller', 'Обезболивающее', 'gear', 1, 'drug', { drug: 'painkiller', aliases: ['обезболивающие'] }),
  // --- Прочее снаряжение. ---
  item('recoilGlove', 'Перчатка-амортизатор', 'gear', 3, 'other', { antiHeavy: true, glove: true, kinds: ALL }),
  // Своё правило: оружию ближнего боя отряда — «Шок» (30% оглушить цель: на 1–3 к10 она пропускает ход). Дорого: сильный контроль.
  item('shockGlove', 'Шоковая перчатка', 'gear', 8, 'other', { shockGlove: true, aliases: ['шоковые перчатки'] }),
  item('bionicLegs', 'Бионические ноги', 'implant', 4, 'bionic', { move: 1 }),
  item('bionicArms', 'Бионические руки', 'implant', 4, 'bionic', { meleeBonus: 1 }),
  item('bionicEyes', 'Бионические глаза', 'implant', 4, 'bionic', { detect: 1, sense: 'goggles', flashImmune: true }),
  item('subdermal', 'Подкожная броня', 'implant', 6, 'bionic', { armor: 1 }),
  item('mechadendrites', 'Механодендриты', 'implant', 6, 'bionic', { repairBoost: 5, repairCharges: 2 }),
  item('mounts', 'Ездовые животные', 'gear', 6, 'mount', { move: 2, charge: true, kinds: ['lightInfantry', 'infantry'], aliases: ['кони', 'ездовые ящеры', 'кавалерия', 'кони / ездовые ящеры (кавалерия)'] }),
  item('warDogs', 'Боевые псы', 'gear', 3, 'beast', { detect: 1, sense: 'nose' }),
  item('cyberMastiffs', 'Кибер-мастифы', 'gear', 5, 'beast', { detect: 1, sense: 'nose', meleeBonus: 1, aliases: ['кибермастифы'] }),
  item('holyIcon', 'Святая икона', 'gear', 5, 'relic', { icon: 5, kinds: ALL }),
  item('litany', 'Свиток литаний', 'gear', 3, 'relic', { litany: true, kinds: ALL }),
  item('holyOil', 'Освящённое масло', 'gear', 2, 'relic', { holyOil: true, kinds: ALL }),
  item('teleporter', 'Портативный телепортер', 'gear', 15, 'archeotech', { teleport: 6 }),
  item('xenoAuspex', 'Ксено-ауспик', 'gear', 6, 'detect', { detect: 2, sense: 'scanner', kinds: ALL }),
  item('chaosIcon', 'Икона Хаоса', 'gear', 4, 'relic', { terror: 2, kinds: ALL }),
  item('talisman', 'Талисман', 'gear', 2, 'other', { talisman: true, kinds: ALL, aliases: ['оберег'] }),
  item('survivalSuit', 'Костюм для выживания', 'gear', 2, 'other', { climate: true, aliases: ['костюм выживания'] }),
  // --- Доктрины пехоты Вольных торговцев (вид «upgrade»: у отряда династии одна). Своё правило. ---
  item('docDrill', 'Строевая муштра', 'upgrade', 10, 'doctrine', { damage: 1 }),
  item('docPlates', 'Усиленные пластины', 'upgrade', 12, 'doctrine', { armor: 1 }),
  item('docHardened', 'Закалка', 'upgrade', 10, 'doctrine', { hp: 10 }),
  item('docMarch', 'Марш-бросок', 'upgrade', 10, 'doctrine', { move: 1 }),
  item('docRifle', 'Стрелковая школа', 'upgrade', 10, 'doctrine', { range: 1 }),
  item('docAP', 'Бронебойная выучка', 'upgrade', 12, 'doctrine', { pen: 1 }),
  item('docVolley', 'Залповый огонь', 'upgrade', 15, 'doctrine', { volley: true }),
  item('docDigIn', 'Окопаться', 'upgrade', 12, 'doctrine', { dugIn: 1 }),
  item('docDiscipline', 'Железная дисциплина', 'upgrade', 15, 'doctrine', { discipline: true }),
  item('docVengeance', 'Месть династии', 'upgrade', 12, 'doctrine', { vengeance: 2 }),
  item('docBoarding', 'Абордажная выучка', 'upgrade', 12, 'doctrine', { meleeBonus: 1, boarding: true }),
  item('docBanner', 'Под знаменем', 'upgrade', 10, 'doctrine', { underBanner: 1 }),
  item('docFireMove', 'Огонь и манёвр', 'upgrade', 15, 'doctrine', { fireMove: true }),
  item('docMedics', 'Полевые медики', 'upgrade', 15, 'doctrine', { selfHeal: 2 }),
  item('docVoid', 'Пустотная выучка', 'upgrade', 10, 'doctrine', { voidDrill: true }),
  item('docMarksmen', 'Меткие стрелки', 'upgrade', 12, 'doctrine', { longShot: 1 }),
  item('docBayonet', 'Штыковой удар', 'upgrade', 12, 'doctrine', { chargeMelee: 2 }),
  item('docAmbush', 'Засадная подготовка', 'upgrade', 12, 'doctrine', { stealthBoost: 1 }),
  item('docSappers', 'Сапёрная рота', 'upgrade', 10, 'doctrine', { sappers: 1 }),
  item('docStubborn', 'Стойкость гвардии', 'upgrade', 12, 'doctrine', { moraleMax: 10 }),
  // --- Снаряжение техники (своё правило по «Только войне»; все фракции). ---
  item('vSmoke', 'Дымовые пусковые', 'gear', 3, 'vehicleGear', { smokeLaunch: true, kinds: VEH, aliases: ['дымовые гранатомёты'] }),
  item('vHunterKiller', 'Ракета «Охотник-убийца»', 'gear', 4, 'vehicleGear', { extraSecondary: 'Охотник-убийца', kinds: VEH, aliases: ['охотник-убийца'] }),
  item('vDozer', 'Бульдозерный отвал', 'gear', 3, 'vehicleGear', { ignoreZoneMove: true, kinds: VEH, aliases: ['отвал'] }),
  item('vExtraArmor', 'Дополнительная бронеплита', 'gear', 5, 'vehicleGear', { armor: 1, kinds: VEH, aliases: ['дополнительная броня'] }),
  item('vCamo', 'Маскировочная сеть', 'gear', 3, 'vehicleGear', { dugIn: 1, kinds: VEH, aliases: ['маскировочная сетка'] }),
  item('vSearchlight', 'Прожектор', 'gear', 2, 'vehicleGear', { detect: 1, sense: 'light', kinds: VEH }),
  item('vTrackGuards', 'Гусеничные щитки', 'gear', 3, 'vehicleGear', { trackGuards: true, kinds: VEH }),
  item('vPintleStubber', 'Турельный тяжёлый стаббер', 'gear', 4, 'vehicleGear', { extraSecondary: 'Тяжёлый стаббер', kinds: VEH, aliases: ['турельный стаббер'] }),
  item('vPintleStorm', 'Турельный штурм-болтер', 'gear', 5, 'vehicleGear', { extraSecondary: 'Штурм-болтер', kinds: VEH }),
  // По лору (своё правило по числам). factions: imperial — династии и союзники Империума; chaos; orks. templates — только эти машины.
  item('vMinePlough', 'Минный трал', 'gear', 3, 'vehicleGear', { minePlough: true, kinds: VEH, factions: ['imperial', 'chaos'], aliases: ['трал'] }),
  item('vRoughTerrain', 'Модификация для бездорожья', 'gear', 3, 'vehicleGear', { roughTerrain: true, kinds: VEH, factions: ['imperial', 'chaos'] }),
  item('vForcedEngine', 'Форсированный двигатель', 'gear', 3, 'vehicleGear', { move: 1, kinds: VEH, aliases: ['форсированный', 'усиленный двигатель'] }), // 0.114.0: +1 к движению в бою (своё правило)
  item('vCommand', 'Улучшенная связь (командная машина)', 'gear', 6, 'vehicleGear', { commandAura: 1, kinds: VEH, factions: ['imperial'], aliases: ['улучшенная связь', 'командная машина'] }),
  item('vCeramite', 'Керамитовое покрытие', 'gear', 6, 'vehicleGear', { ceramite: 3, kinds: VEH, templates: ['astartes-dread', 'chaos-helbrute'], templateNote: 'Астартес и легионы Хаоса', aliases: ['керамит'] }),
  item('vDaemonic', 'Демоническая одержимость', 'gear', 8, 'vehicleGear', { selfHeal: 5, move: -1, kinds: VEH, factions: ['chaos'] }),
  item('vDestroyerBlades', 'Клинки-уничтожители', 'gear', 4, 'vehicleGear', { ramInfantry: 2, kinds: VEH, factions: ['chaos'] }),
  item('vHavoc', 'Пусковая «Хэвок»', 'gear', 5, 'vehicleGear', { extraSecondary: 'Пусковая «Хэвок»', kinds: VEH, factions: ['chaos'] }),
  // --- Выучка экипажей техники (вид «улучшение» — одно на машину). Своё правило. ---
  item('crewVeteran', 'Ветеранский экипаж', 'upgrade', 12, 'crew', { mainDamage: 1, kinds: VEH }),
  item('crewDriver', 'Механик-водитель', 'upgrade', 10, 'crew', { move: 1, kinds: VEH }),
  item('crewGunner', 'Наводчик-снайпер', 'upgrade', 10, 'crew', { mainRange: 1, kinds: VEH }),
  item('crewTechpriest', 'Техножрец на борту', 'upgrade', 12, 'crew', { crewRepair: 10, kinds: VEH }),
  item('crewAP', 'Бронебойные снаряды экипажа', 'upgrade', 12, 'crew', { mainPen: 1, kinds: VEH, aliases: ['бронебойные снаряды танка'] }),
  item('crewAce', 'Танковый ас', 'upgrade', 15, 'crew', { fireMove: true, kinds: VEH }),
  item('crewRammer', 'Таранщик', 'upgrade', 10, 'crew', { ramBonus: 3, kinds: VEH }),
]);
export const GRENADE_RANGE = 3, UNDERBARREL_RANGE = 5, TELEPORT_RANGE = 6;
export const FIELD_OVERLOAD = Object.freeze({ poor: 20, common: 10, good: 5, best: 1 });
export const ARMY_GEAR_BY_ID = Object.freeze(Object.fromEntries(ARMY_GEAR.map(g => [g.id, g])));
export const STEALTH_MAX = 6;
export const SCOUT_RANGE = 4;

const norm = s => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim();
/** Орочьи названия снаряжения: эффекты те же, в армии орков показываются и принимаются эти слова. */
export const ORK_GEAR_NAMES = Object.freeze({
  synthskin: 'Шкура-неваляшка',
  nightCloak: 'Тёмная тряпка',
  chameleoline: 'Пятнистый плащ',
  holosuit: 'Мигалка-невидимка',
  stummer: 'Тихоня',
  nightShroud: 'Ночная накидка',
  filterPlugs: 'Затычки в нос',
  respirator: 'Нюхало-фильтр',
  rebreather: 'Дыхательный бак',
  emergencyKit: 'Сундук на всякий случай',
  detox: 'Прочистка',
  bionicLungs: 'Железные лёгкие',
  lungFilter: 'Сопло-фильтр',
  sealedHull: 'Заваренный корпус',
  auspex: 'Нюх-трещалка',
  auspexLocke: 'Ваще-трещалка',
  magnocle: 'Глядун',
  predatorVisor: 'Зыркалка',
  photoVisor: 'Тёмные стёклы',
  blacksunFilter: 'Чёрные стёклы',
  aetherGoggles: 'Блестящие гляделки',
  servoSkull: 'Летучая башка',
  huntingHawk: 'Ловчий сквиг',
  trackingDevice: 'Пищалка-следилка',
  targetLock: 'Целилка',
  earlyWarning: 'Орало-предупредитель',
  medkit: 'Мешок дока',
  medkitPlus: 'Большой мешок дока',
  combiTool: 'Ключ-на-всё',
  diagnostor: 'Тыкалка дока',
  injector: 'Шприц-колотун',
  voxBead: 'Орало-в-ухо',
  voxCaster: 'Большое орало',
  chrono: 'Тикалка',
  banner: 'Боевой стяг',
  jumpPack: 'Ракетный ранец',
  gravChute: 'Парашютина',
  grapnel: 'Крюк на верёвке',
  belay: 'Цеплялка',
  armorPrimitive: 'Шкуры и железки',
  armorFlak: 'Ржавые пластины',
  armorMesh: 'Кольчуга из гаек',
  armorCarapace: 'Толстые пластины',
  armorHeavyCarapace: 'Ваще толстые пластины',
  armorPower: 'Варбосская броня',
  armorTerminator: 'Мега-броня Варбосса',
  armorVoid: 'Космо-банка',
  armorSelenite: 'Космо-банка с заплатками',
  battleShield: 'Щит-дверь',
  assaultShield: 'Большой щит-дверь',
  refractor: 'Отпихивалка',
  conversionField: 'Слепящая отпихивалка',
  displacerField: 'Прыгалка',
  holoField: 'Мигающее поле',
  weaponPoor: 'Гнутая пушка',
  weaponGood: 'Ладная пушка',
  weaponBest: 'Ваще крутая пушка',
  modScope: 'Гляделка на стволе',
  modCollimator: 'Красная точка',
  modBayonet: 'Тыкалка',
  modMag: 'Ещё больше пуль!',
  modUnderbarrel: 'Подствольная бумкалка',
  modDesignator: 'Красный лучик',
  modGyro: 'Крутилка-держалка',
  modMonoedge: 'Ваще острая заточка',
  modTwin: 'Два ствола лучше!',
  personalNamed: 'Пушка с именем',
  personalLucky: 'Счастливая пушка',
  personalNotches: 'Зарубки на пушке',
  personalCare: 'Мекова подкрутка',
  ammoAP: 'Пробивные пули',
  ammoDumdum: 'Рваные пули',
  ammoHellfire: 'Злые болты',
  ammoIncendiary: 'Горючие пули',
  ammoTracer: 'Светящиеся пули',
  shellHE: 'Бумкие снаряды',
  shellAP: 'Пробивные снаряды',
  shellSmoke: 'Вонючие снаряды',
  shellIncendiary: 'Горючие снаряды',
  grenFrag: 'Бумка',
  grenKrak: 'Большая бумка',
  shockGlove: 'Трескучая клешня',
  weaponRelic: 'Ваще-ваще древняя пушка',
  grenSmoke: 'Вонючка',
  grenPhoton: 'Слепилка',
  grenGas: 'Душилка',
  grenFire: 'Жгучка',
  grenHallu: 'Грибная бумка',
  grenWeb: 'Путалка',
  grenPlasma: 'Светящаяся бумка',
  backpack: 'Мешок для бумок',
  mineAP: 'Бумс-ловушки',
  mineAT: 'Большая бумс-ловушка',
  meltaBomb: 'Плавилка',
  demoCharge: 'Ящик бумса',
  screamer: 'Орущая ловушка',
  stimm: 'Грибной отвар',
  frenzon: 'Злючий сок',
  painkiller: 'Тупилка',
  recoilGlove: 'Держалка-перчатка',
  bionicLegs: 'Железные ноги',
  bionicArms: 'Железные клешни',
  bionicEyes: 'Железный глаз',
  subdermal: 'Пластины под шкурой',
  mechadendrites: 'Мекова рука',
  mounts: 'Боевые кабаны',
  warDogs: 'Нюхачи-сквиги',
  cyberMastiffs: 'Железные сквиги',
  teleporter: 'Шокова телепорталка',
  xenoAuspex: 'Чужая трещалка',
  talisman: 'Счастливый зуб',
  vSmoke: 'Вонючие трубы', vHunterKiller: 'Большой рокит', vDozer: 'Ковш-сгребалка', vExtraArmor: 'Ещё листы', vCamo: 'Кусты на броне',
  vSearchlight: 'Светилка', vTrackGuards: 'Железные юбки', vPintleStubber: 'Пулялка на крыше', vPintleStorm: 'Двойная пулялка на крыше',
  survivalSuit: 'Шуба-банка',
});
const BY_NAME = new Map(ARMY_GEAR.flatMap(g => [g.name, ...g.aliases, ...(ORK_GEAR_NAMES[g.id] ? [ORK_GEAR_NAMES[g.id]] : [])].map(n => [norm(n), g])));
/** Название предмета для фракции: у орков — орочье. */
export const gearLabel = (g, faction = '') => (faction === 'orks' && ORK_GEAR_NAMES[g?.id]) || g?.name || '';
/** Предмет каталога по id или названию (строки списков проекта). Неизвестное — null. */
export const findGear = line => ARMY_GEAR_BY_ID[line] || BY_NAME.get(norm(line)) || BY_NAME.get(norm(line).replace(/\s*[(:].*$/, '')) || null;
/** Все известные предметы отряда: снаряжение + улучшения, без повторов. */
export function unitGear(unit) {
  const seen = new Set(), out = [];
  for (const line of [...(unit?.baseGear || []), ...(unit?.gear || []), ...(unit?.improvements || [])]) {
    const g = findGear(line);
    if (g && !seen.has(g.id)) { seen.add(g.id); out.push(g); }
  }
  return out;
}

/** Проверка набора для отряда. Возвращает список ошибок (пустой — всё можно). */
/** Группа фракции для лорных ограничений: orks, chaos, остальные — imperial. */
export const factionGroup = faction => (faction === 'orks' ? 'orks' : faction === 'chaos' ? 'chaos' : 'imperial');
/** Лимит снаряжения обычной машины (элитная — без лимита; орки — без лимита). Своё правило. */
export const VEHICLE_GEAR_LIMIT = 4;
export function gearErrors(lines, { kind = 'infantry', faction = '', templateId = '', elite = false } = {}) {
  const errors = [], ids = [];
  for (const line of lines || []) {
    const g = findGear(line);
    if (!g) continue;
    if (ids.includes(g.id)) { errors.push(`«${g.name}» уже есть: повторы одного предмета нельзя.`); continue; }
    ids.push(g.id);
    if (g.kinds && !g.kinds.includes(kind)) errors.push(`«${g.name}» — только для пехоты.`);
    if (g.factions && !g.factions.includes(factionGroup(faction))) errors.push(g.id === 'armorPrimitive' && factionGroup(faction) === 'imperial' ? 'Имперские отряды — высокий технологический уровень: примитивная броня им недоступна.' : `«${g.name}» — не для этой фракции (по лору).`);
    if (g.templates && templateId && !g.templates.includes(String(templateId))) errors.push(`«${g.name}» — только ${g.templateNote || 'для особых машин'} (по лору).`);
    if (g.eliteOnly && !elite) errors.push(`«${g.name}» — только для элитных отрядов (метку ставит ведущий).`);
  }
  const items = ids.map(id => ARMY_GEAR_BY_ID[id]);
  if ([...VEH, 'superHeavy', 'titan', 'air'].includes(kind) && faction !== 'orks' && !elite && items.filter(g => g.kind === 'gear').length > VEHICLE_GEAR_LIMIT)
    errors.push(`У обычной машины не больше ${VEHICLE_GEAR_LIMIT} предметов снаряжения (у элитной — без лимита, метку ставит ведущий).`);
  if (items.filter(g => g.group === 'gas').length > 1) errors.push('Защита от газа — только один вариант на отряд.');
  if (items.filter(g => g.group === 'armor').length > 1) errors.push('Только одна броня на отряд.');
  if (items.filter(g => g.group === 'shield').length > 1) errors.push('Только один щит на отряд.');
  if (items.filter(g => g.group === 'field').length > 1) errors.push('Только одно силовое поле на отряд.');
  if (items.some(g => g.suit) && items.some(g => g.stealthBase)) errors.push('Синтекожа и голокостюм не надеваются под разведброню тау.');
  if (items.filter(g => g.medical).length > 1) errors.push('Медицинская сумка, улучшенная сумка и комбиинструмент — только один из трёх.');
  if (items.filter(g => g.vox).length > 1) errors.push('Вокс-бусина и вокс-вещатель взаимоисключающие.');
  if (items.filter(g => g.group === 'quality').length > 1) errors.push('Качество оружия — только одно.');
  if (items.filter(g => g.group === 'weaponMod').length > 2) errors.push('Не больше двух модификаций оружия.');
  if (items.filter(g => g.group === 'personal').length > 1) errors.push('Персонализация — одна на отряд.');
  if (items.filter(g => g.group === 'ammo').length > 1) errors.push('Один вид особых боеприпасов на отряд.');
  if (items.filter(g => g.group === 'shell').length > 1) errors.push('Один вид снарядов на бой.');
  if (items.some(g => g.group === 'shell') && kind !== 'artillery') errors.push('Снаряды выбирают артиллерия и миномёты (для миномёта пехоты ведущий решает сам).');
  { const n = items.filter(g => g.group === 'grenade').length, cap = items.some(g => g.pack) ? 3 : 1;
    if (n > cap) errors.push(cap === 3 ? 'С рюкзаком — не больше трёх видов гранат.' : 'Без рюкзака — только один вид гранат.'); }
  if (items.some(g => g.glove) && items.some(g => g.wmod === 'gyro')) errors.push('Перчатка-амортизатор и гиростабилизатор взаимоисключающие.');
  if (items.some(g => g.group === 'mount') && items.some(g => g.stealth || g.stealthBase || g.id === 'grapnel'))
    errors.push('Кавалерии нельзя невидимость и кошку.');
  if (items.filter(g => g.tauModule).length > 1) errors.push('Модули обнаружения тау заменяют друг друга: только один.');
  if (faction !== 'orks' && items.filter(g => g.kind === 'upgrade').length > 1) errors.push('У отряда династии — не больше одного улучшения.');
  if (items.some(g => g.stealthBoost) && !items.some(g => g.stealth) && !items.some(g => g.kind === 'upgrade' && g.stealthBoost))
    errors.push('Молчун только усиливает невидимость: нужен ещё маскирующий предмет.');
  return errors;
}
/** Сумма цен известных предметов списка. */
export const gearPrice = lines => [...new Set((lines || []).map(findGear).filter(Boolean))].reduce((s, g) => s + g.price, 0);

/** Скорость в невидимости: основа ½, 1-й уровень ¾, с 3-го — полная +1 (с округлением вверх). */
export function stealthMoveLimit(limit, level) {
  const n = Math.max(0, Number(limit) || 0);
  if (level >= 3) return n + 1;
  if (level >= 1) return Math.ceil(n * 0.75);
  return Math.ceil(n / 2);
}

/** Особенности отряда от снаряжения и улучшений. */
/** Профиль снаряжения считается часто (каждая отрисовка боя) — кэш по составу снаряжения. */
const PROFILE_CACHE = new Map();
export function gearProfile(unit) {
  const key = [...(unit?.baseGear || []), '|', ...(unit?.gear || []), '|', ...(unit?.improvements || [])].join('\u0001') + '#' + (Number(unit?.stealthBase) || 0) + '#' + (unit?.weapon?.scope ? 1 : 0);
  let hit = PROFILE_CACHE.get(key);
  if (!hit) { hit = Object.freeze(computeGearProfile(unit)); if (PROFILE_CACHE.size > 500) PROFILE_CACHE.clear(); PROFILE_CACHE.set(key, hit); }
  return hit;
}
function computeGearProfile(unit) {
  const items = unitGear(unit);
  const has = id => items.some(g => g.id === id);
  // Невидимость: маскирующие предметы + усилители, если есть хотя бы один источник невидимости.
  const sources = items.filter(g => g.stealth).length + Math.max(Number(unit?.stealthBase) || 0, ...items.map(g => g.stealthBase || 0));
  const boosts = items.filter(g => g.stealthBoost).length;
  const stealthLevel = sources > 0 ? Math.min(STEALTH_MAX, sources + boosts) : 0;
  // Обнаружение: лучший радиус + 1 за каждый ещё один вид (сканер / очки / прицел); один вид не складывается.
  const senses = items.filter(g => g.detect);
  const kinds = new Set(senses.map(g => g.sense));
  if (unit?.weapon?.scope) kinds.add('scope');
  const best = Math.max(0, ...senses.map(g => g.detect), kinds.has('scope') ? 1 : 0);
  const moduleBonus = items.filter(g => g.detectBonus).reduce((s, g) => s + g.detectBonus, 0);
  const detectRadius = best ? best + Math.max(0, kinds.size - 1) + moduleBonus : moduleBonus;
  const armorItem = items.find(g => g.group === 'armor') || null;
  const gasItem = items.find(g => g.group === 'gas') || (armorItem?.sealed ? { id: armorItem.id, gas: 'immune' } : null);
  return {
    items,
    stealthLevel,
    detectRadius,
    mark: items.find(g => g.mark)?.mark || null,
    scout: items.find(g => g.scout)?.scout || null,
    ignoreCover: items.some(g => g.ignoreCover),
    armorPierce: items.reduce((s, g) => s + (g.armorPierce || 0), 0),
    armor: items.reduce((s, g) => s + (g.armor || 0), 0),
    move: items.reduce((s, g) => s + (g.move || 0), 0) + (items.some(g => g.group === 'armor' && g.light) ? 1 : 0),
    damage: items.reduce((s, g) => s + (g.damage || 0), 0),
    flashImmune: items.some(g => g.flashImmune),
    gas: gasItem ? { id: gasItem.id, mode: gasItem.gas, charges: gasItem.gasCharges || 0 } : null,
    detox: has('detox'),
    heal: Math.max(0, ...items.map(g => g.heal || 0)),
    repair: Math.max(0, ...items.map(g => g.repair || 0)) + (items.some(g => g.repair) ? items.reduce((s, g) => s + (g.repairBoost || 0), 0) : 0),
    healMult: items.some(g => g.healMult) ? 1.5 : 1,
    injector: has('injector'),
    quality: Math.max(0, ...items.map(g => g.quality || 0)),
    markBoost: items.reduce((s, g) => s + (g.markBoost || 0), 0),
    banner: has('banner'),
    jump: Math.max(0, ...items.map(g => g.jump || 0)),
    gravChute: has('gravChute'),
    climb: has('grapnel'),
    belay: has('belay'),
    armorItem: armorItem ? armorItem.name : null,
    armorValue: armorItem ? armorItem.armorValue : null,
    light: Boolean(armorItem?.light),
    sealed: Boolean(armorItem?.sealed),
    unstoppable: Boolean(armorItem?.unstoppable),
    meleeBonus: items.reduce((s, g) => s + (g.meleeBonus || 0), 0),
    firstHitReduce: Math.max(0, ...items.map(g => g.firstHitReduce || 0)),
    shield: Math.max(0, ...items.map(g => g.shield || 0)),
    shieldMove: Math.min(0, ...items.map(g => g.shieldMove || 0)),
    field: Math.max(0, ...items.map(g => g.field || 0)),
    displace: items.some(g => g.displace),
    // Оружие и расходники.
    weaponQuality: items.find(g => g.weaponQuality)?.weaponQuality || 'common',
    weaponMods: new Set(items.filter(g => g.wmod).map(g => g.wmod)),
    personal: items.find(g => g.personal)?.personal || null,
    ammo: items.find(g => g.ammo)?.ammo || null,
    shell: items.find(g => g.shell)?.shell || null,
    antiHeavy: items.some(g => g.antiHeavy),
    glove: items.some(g => g.glove),
    shockGlove: items.some(g => g.shockGlove),
    grenades: items.filter(g => g.grenade).map(g => ({ id: g.id, name: g.name, ...g.grenade })),
    grenadeRange: items.some(g => g.wmod === 'underbarrel') ? UNDERBARREL_RANGE : GRENADE_RANGE,
    mines: items.filter(g => g.mine).map(g => ({ id: g.id, name: g.name, ...g.mine })),
    drugs: items.filter(g => g.drug).map(g => g.drug),
    moraleMax: items.reduce((s, g) => s + (g.moraleMax || 0), 0),
    repairBoost: items.reduce((s, g) => s + (g.repairBoost || 0), 0),
    repairCharges: Math.max(1, ...items.map(g => g.repairCharges || 0)),
    charge: items.some(g => g.charge),
    icon: Math.max(0, ...items.map(g => g.icon || 0)),
    litany: items.some(g => g.litany),
    holyOil: items.some(g => g.holyOil),
    teleport: Math.max(0, ...items.map(g => g.teleport || 0)),
    terror: items.reduce((s, g) => s + (g.terror || 0), 0),
    talisman: items.some(g => g.talisman),
    climate: items.some(g => g.climate),
    // Доктрины и дары.
    range: items.reduce((s, g) => s + (g.range || 0), 0),
    pen: items.reduce((s, g) => s + (g.pen || 0), 0),
    hp: items.reduce((s, g) => s + (g.hp || 0), 0),
    volley: items.some(g => g.volley),
    dugIn: items.reduce((s, g) => s + (g.dugIn || 0), 0),
    discipline: items.some(g => g.discipline),
    vengeance: items.reduce((s, g) => s + (g.vengeance || 0), 0),
    boarding: items.some(g => g.boarding),
    underBanner: items.reduce((s, g) => s + (g.underBanner || 0), 0),
    fireMove: items.some(g => g.fireMove),
    selfHeal: items.reduce((s, g) => s + (g.selfHeal || 0), 0),
    voidDrill: items.some(g => g.voidDrill),
    longShot: items.reduce((s, g) => s + (g.longShot || 0), 0),
    chargeMelee: items.reduce((s, g) => s + (g.chargeMelee || 0), 0),
    sappers: items.reduce((s, g) => s + (g.sappers || 0), 0),
    // Техника.
    smokeLaunch: items.some(g => g.smokeLaunch),
    extraSecondary: items.filter(g => g.extraSecondary).map(g => g.extraSecondary),
    ignoreZoneMove: items.some(g => g.ignoreZoneMove),
    trackGuards: items.some(g => g.trackGuards),
    mainDamage: items.reduce((s, g) => s + (g.mainDamage || 0), 0),
    mainRange: items.reduce((s, g) => s + (g.mainRange || 0), 0),
    mainPen: items.reduce((s, g) => s + (g.mainPen || 0), 0),
    crewRepair: Math.max(0, ...items.map(g => g.crewRepair || 0)),
    ramBonus: items.reduce((s, g) => s + (g.ramBonus || 0), 0),
    minePlough: items.some(g => g.minePlough),
    roughTerrain: items.some(g => g.roughTerrain),
    commandAura: Math.max(0, ...items.map(g => g.commandAura || 0)),
    ceramite: Math.max(0, ...items.map(g => g.ceramite || 0)),
    ramInfantry: items.reduce((s, g) => s + (g.ramInfantry || 0), 0),
  };
}

/**
 * «Метка» с уровнями (снимается первым попаданием):
 * 1 — +1 урон отрядам с дальностью 5+; 2 — +1 урон с дальностью 4+; 3 — +2 урона с дальностью 4+.
 * Магнокль и сервочереп ставят 1-й уровень, ястреб — 2-й; Хроно в отряде +1 (предел 3).
 */
export const MARK_MAX = 4;
const MARK_BASE = Object.freeze({ mark: 1, improved: 2 });
export const markLevel = mark => {
  if (!mark) return 0;
  if (typeof mark === 'string') return MARK_BASE[mark] || 0;
  return Math.min(MARK_MAX, Math.max(0, Number(mark.level) || MARK_BASE[mark.type] || 0));
};
export const placedMarkLevel = (type, profile) => Math.min(MARK_MAX, (MARK_BASE[type] || 1) + (Number(profile?.markBoost) || 0));
export function markBonus(mark, attackerRange) {
  const lvl = markLevel(mark), r = Number(attackerRange) || 0;
  if (lvl >= 4) return r >= 3 ? 2 : 0;
  if (lvl === 3) return r >= 4 ? 2 : 0;
  if (lvl === 2) return r >= 4 ? 1 : 0;
  if (lvl === 1) return r >= 5 ? 1 : 0;
  return 0;
}
/** Лечение (сумки) и ремонт (комбиинструмент) с Диагностором: +50%, округление вверх. */
export const healAmount = (base, profile) => Math.ceil((Number(base) || 0) * (Number(profile?.healMult) || 1));
/** Отряд пехоты (лечится сумкой) или техника (чинится комбиинструментом). */
export const isInfantryKind = kind => INFANTRY.includes(kind);
/** Действий за ход: пехота — 2, техника — 3. */
export const apMax = unit => unit && !isInfantryKind(unit.kind) && unit.kind !== 'other' ? 3 : 2;
/** Мастерство (качество d100) с вокс-связью. */
export const gearQuality = unit => gearProfile(unit).quality;
export const BANNER_RANGE = 2, BANNER_MORALE = 15, BANNER_COOLDOWN = 3;
/** Порог побега с жезлом лорда-капитана. */
export const ROD_ROUT_FRACTION = 0.1;
export const isRod = name => /жезл\s+лорда[-\s]капитана/i.test(String(name || ''));

/**
 * Защита от газа при входе в зону (для будущих гранат и зон газа).
 * state: {charges, plugsUsed, detoxUntil}; zones — сколько зон газа отряд начал ход или вошёл за раунд;
 * attacked — газ пришёл атакой в этот ход. Возвращает {protected, state}.
 */
export function gasCheck(profile, state = {}, { zones = 1, attacked = false, round = 1, sealed = false } = {}) {
  const s = { ...state };
  if (sealed || (Number(s.detoxUntil) || 0) >= round) return { protected: true, state: s };
  const g = profile?.gas;
  if (!g) return { protected: false, state: s };
  if (g.mode === 'immune') return { protected: true, state: s };
  if (g.mode === 'charges') {
    const left = s.charges ?? g.charges;
    if (left >= zones) { s.charges = left - zones; return { protected: true, state: s }; }
    s.charges = 0; return { protected: false, state: s };
  }
  if (g.mode === 'plugs') {
    if (attacked && !s.plugsUsed) { s.plugsUsed = round; return { protected: true, state: s }; }
    return { protected: s.plugsUsed === round, state: s };
  }
  return { protected: false, state: s };
}

/**
 * Слияние орков: остаётся всё снаряжение, но теряется до двух предметов —
 * сначала те, что были только у меньшего отряда, затем только у большего, затем общие.
 */
export function mergeOrkGear(bigLines = [], smallLines = []) {
  const big = [...new Set(bigLines.map(String))], small = [...new Set(smallLines.map(String))];
  const union = [...big, ...small.filter(x => !big.includes(x))];
  const order = [...small.filter(x => !big.includes(x)), ...big.filter(x => !small.includes(x)), ...big.filter(x => small.includes(x))];
  const drop = new Set(order.slice(0, Math.min(2, union.length)));
  return union.filter(x => !drop.has(x));
}
