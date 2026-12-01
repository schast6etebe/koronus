// Характеристики шаблонов вместо заготовок (своё правило 0.103.0, черновик ведущего: числа можно править).
// Ориентиры: гвардия — 50 хитов, мощь 4, качество 35; Химера — 52/6; Леман Русс — 76/8; Бейнблейд — 130/12.
// Техника задаётся как 10 человек × хиты-на-десяток = хиты. Имена оружия — из каталога, чтобы работали особенности.
const W = (name, range, penetration, bonus) => ({ name, range, penetration, bonus });
const V = (hp, basePower, quality, movement, weapon) => ({ personnel: 10, hpPerTen: hp, basePower, quality, movement, weapon });
const I = (personnel, hpPerTen, basePower, quality, movement, weapon) => ({ personnel, hpPerTen, basePower, quality, movement, weapon });

export const STAT_FIX = Object.freeze({
  // ---- Орки ----
  'ork-boyz': I(500, 1, 5, 30, 3, W('Чоппа', 1, 1, 2)),
  'ork-gretchin': I(300, 1, 2, 25, 4, W('Гротские пушки', 3, 0, 0)),
  'ork-nobz': I(200, 3, 6, 38, 3, W('Чоппа', 1, 2, 3)),
  'ork-meganobz': I(100, 6, 7, 40, 2, W('Силовая клешня', 1, 6, 4)),
  'ork-stormboyz': I(200, 2, 5, 32, 5, W('Чоппа', 1, 1, 2)),
  'ork-kommandos': I(150, 2, 5, 40, 3, W('Чоппа', 1, 1, 2)),
  'ork-snoriki': I(150, 2, 4, 38, 3, W('Чоппа', 1, 1, 1)),
  'ork-tankbustas': I(200, 2, 5, 32, 3, W('Рокит-ланча', 6, 6, 3)),
  'ork-flash-gitz': I(150, 3, 6, 36, 3, W('Большая шута', 6, 2, 3)),
  'ork-troveschik': I(100, 3, 5, 40, 5, W('Чоппа', 1, 1, 2)),
  'ork-wyrdboy': I(40, 4, 6, 35, 3, W('Пси-энергия', 6, 3, 4)),
  'ork-painboy': I(50, 4, 5, 38, 3, W('Медицинская пила', 1, 2, 2)),
  'ork-mek': I(50, 4, 5, 38, 3, W('Кустом мега-бласта', 5, 5, 3)),
  'ork-squighandler': I(100, 2, 4, 30, 4, W('Укус сквига', 1, 0, 2)),
  'ork-squiggoth': V(70, 7, 30, 3, W('Орудия платформы', 6, 3, 4)),
  'ork-trukk': V(30, 4, 32, 6, W('Большая шута', 6, 1, 1)),
  'ork-buggy': V(24, 4, 34, 7, W('Большая шута', 6, 1, 2)),
  'ork-boebanka': V(36, 5, 32, 4, W('Рокит-ланча', 6, 5, 3)),
  'ork-grot-tanks': V(28, 4, 28, 5, W('Большая шута', 6, 1, 1)),
  'ork-battlewagon': V(60, 6, 34, 5, W('Большая шута', 6, 2, 3)),
  'ork-wartruck': V(50, 6, 34, 5, W('Бортовые пушки', 6, 4, 4)),
  'ork-deff-dread': V(56, 7, 36, 4, W('Силовая клешня', 1, 6, 5)),
  'ork-gorkanaft': V(100, 10, 36, 3, W('Мегапушка', 8, 7, 7)),
  'ork-stompa': V(160, 12, 36, 3, W('Тяжёлые пушки', 8, 8, 8)),
  'ork-gargant': V(260, 14, 36, 2, W('Титанические орудия', 9, 9, 10)),
  'ork-dakkajet': V(36, 5, 38, 9, W('Авиационные пушки', 7, 3, 3)),
  'ork-burna-bommer': V(40, 6, 36, 7, W('Бомбовое вооружение', 2, 5, 7)),
  'ork-blitza-bommer': V(44, 6, 36, 8, W('Бортовые пушки', 7, 4, 4)),
  // ---- Хаос: техника и элита ----
  'chaos-cargo8': V(40, 5, 34, 6, W('Тяжёлый стаббер', 6, 1, 1)),
  'chaos-sentry': V(34, 4, 36, 5, W('Автопушка', 7, 3, 2)),
  'chaos-helbrute': V(56, 8, 38, 4, W('Мульти-мельта', 4, 8, 5)),
  'chaos-eater-dropship': V(54, 6, 38, 8, W('Бортовые орудия', 5, 2, 2)),
  'chaos-defiler': V(100, 10, 38, 4, W('Боевые конечности и пушки', 7, 5, 6)),
  'chaos-hellblade': V(36, 5, 42, 9, W('Спаренные автопушки', 6, 4, 3)),
  'chaos-helltalon': V(48, 6, 40, 8, W('Бомбовый отсек', 2, 6, 8)),
  'chaos-steel-devil': V(70, 9, 38, 5, W('Тяжёлые демонические орудия', 7, 5, 5)),
  'chaos-soulgrinder': V(140, 12, 40, 5, W('Орудия варп-кузни', 8, 7, 7)),
  'chaos-tormentor-devil': V(130, 12, 40, 5, W('Демонические орудия', 8, 7, 8)),
  'chaos-dragon': V(120, 11, 42, 7, W('Адское пламя', 4, 6, 8)),
  'chaos-space-marine': I(40, 10, 7, 45, 3, W('Болтер', 5, 2, 2)),
  'chaos-dark-apostle': I(20, 12, 7, 48, 3, W('Проклятое писание', 4, 2, 3)),
  'chaos-warpsmith-arkturian': I(1, 400, 10, 50, 3, W('Варп-молот', 2, 4, 5)),
  'chaos-daemon-prince-khorne': I(1, 600, 11, 50, 5, W('Адский топор', 1, 5, 6)),
  'chaos-great-unclean-one': I(1, 800, 11, 50, 4, W('Разлагающий клинок', 2, 4, 6)),
  'chaos-lord-of-change': I(1, 650, 11, 50, 5, W('Великая магия варпа', 8, 4, 6)),
  'chaos-keeper-of-secrets': I(1, 650, 11, 50, 6, W('Серповые когти', 2, 5, 6)),
});

/**
 * Природная броня пехоты (своё правило 0.103.0): без брони из снаряжения у пехоты броня 0 — армию надо одевать.
 * Технику, шагоходы и чудовищ это не касается: их броня — мощь шаблона.
 * Здесь — только те, у кого броня «встроена»: шкура, хитин, силовая броня легионов, плоть демонов.
 */
export const NATURAL_ARMOR = Object.freeze({
  'rt-ogryn': 2, 'chaos-traitor-ogryn': 2,
  'ork-boyz': 1, 'ork-nobz': 2, 'ork-meganobz': 7, 'ork-stormboyz': 1, 'ork-kommandos': 1, 'ork-snoriki': 1, 'ork-tankbustas': 1,
  'ork-flash-gitz': 2, 'ork-troveschik': 1, 'ork-wyrdboy': 1, 'ork-painboy': 1, 'ork-mek': 1, 'ork-squighandler': 1,
  'chaos-hound': 1, 'chaos-cherub': 1, 'chaos-nurglings': 1, 'chaos-hound-khorne': 2, 'chaos-fury-tzeentch': 1, 'chaos-daemonette': 1,
  'chaos-mutant': 1, 'chaos-brute-mutant': 2, 'chaos-spawn': 3, 'chaos-blood-butcher': 2,
  'chaos-beast-nurgle': 3, 'chaos-bloodletter': 2, 'chaos-screamer': 2, 'chaos-fiend-slaanesh': 2,
  'chaos-space-marine': 8, 'chaos-dark-apostle': 8, 'chaos-warpsmith-arkturian': 9,
  'chaos-daemon-prince-khorne': 6, 'chaos-great-unclean-one': 6, 'chaos-lord-of-change': 6, 'chaos-keeper-of-secrets': 6,
  'astartes-tactical': 8, 'astartes-assault': 8, 'astartes-devastator': 8, 'astartes-terminator': 10,
  'rel-astartes-tactical': 8, 'rel-astartes-assault': 8, 'rel-astartes-devastator': 8, 'rel-astartes-terminator': 10,
});
