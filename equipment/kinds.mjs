import { categoryFor } from "./catalog.mjs";
// Маленький значок вида предмета рядом с названием: одежда, очки, плащ, костюм, обувь, импланты, инструменты и т. д.
const KIND_BY_PROFILE = {
  preysense: ["fa-glasses", "Очки и визоры"], photoVisor: ["fa-glasses", "Очки и визоры"], stormBlastGoggles: ["fa-glasses", "Очки и визоры"],
  stormTargetMonocle: ["fa-glasses", "Очки и визоры"], blackEtherCrystalGlasses: ["fa-glasses", "Очки и визоры"], tauBlackSunFilter: ["fa-glasses", "Очки и визоры"],
  nightCloak: ["fa-mask", "Плащ"], chameleoline: ["fa-mask", "Плащ"], iridescent: ["fa-shirt", "Одежда"], faithTabard: ["fa-shirt", "Одежда"],
  synthskin: ["fa-user-ninja", "Комбинезон"], survivalSuit: ["fa-user-astronaut", "Защитный костюм"], selenite: ["fa-user-astronaut", "Пустотный костюм"],
  stormScoutSuit: ["fa-user-astronaut", "Пустотный костюм"], stormOilSuit: ["fa-user-ninja", "Комбинезон"], stormHoloSuit: ["fa-user-ninja", "Комбинезон"],
  recoilGlove: ["fa-hand", "Перчатки"], magboots: ["fa-shoe-prints", "Обувь"], faithWhisperBoots: ["fa-shoe-prints", "Обувь"], starsTenvisBoots: ["fa-shoe-prints", "Обувь"],
  harness: ["fa-link", "Страховка и ремни"], gravchute: ["fa-parachute-box", "Ранец и крылья"], jumpPack: ["fa-jet-fighter-up", "Ранец и крылья"],
  stormJumpBelt: ["fa-jet-fighter-up", "Ранец и крылья"], stormWings: ["fa-dove", "Ранец и крылья"], faithEosAmulet: ["fa-gem", "Украшения и талисманы"],
  stormConcealedHolster: ["fa-bag-shopping", "Кобура и сумки"], clothes: ["fa-shirt", "Одежда"], copperPrism: ["fa-hat-wizard", "Головной убор"],
  owPsychicHood: ["fa-hat-wizard", "Головной убор"], bestiaryClawedCollar: ["fa-ring", "Ошейник"], bestiaryExplosiveCollar: ["fa-ring", "Ошейник"],
};
const KIND_BY_NAME = [
  [/имплант|протез|бионическ|кибер|аугмет/i, ["fa-microchip", "Имплант"]],
  [/очки|визор|линз|монокль/i, ["fa-glasses", "Очки и визоры"]], [/плащ|накидк|мантия|ряса/i, ["fa-mask", "Плащ"]],
  [/ботинк|сапог|обувь/i, ["fa-shoe-prints", "Обувь"]], [/перчатк/i, ["fa-hand", "Перчатки"]], [/костюм|комбинезон/i, ["fa-user-astronaut", "Костюм"]],
  [/шлем|капюшон|шапк|повязк/i, ["fa-hat-wizard", "Головной убор"]], [/кобур|сумк|мешок|рюкзак/i, ["fa-bag-shopping", "Кобура и сумки"]],
  [/амулет|талисман|украшен/i, ["fa-gem", "Украшения и талисманы"]], [/одежд|униформ|куртк|гардероб|табард|жилет/i, ["fa-shirt", "Одежда"]],
];
const KIND_BY_CATEGORY = { wearable: ["fa-shirt", "Одежда"], tool: ["fa-screwdriver-wrench", "Инструмент"], drug: ["fa-syringe", "Препарат"], general: ["fa-box", "Снаряжение"] };
export function kindOf(i) {
  const byProfile = KIND_BY_PROFILE[i.profileId];
  if (byProfile) return byProfile;
  const byName = KIND_BY_NAME.find(([re]) => re.test(String(i.name || "")));
  if (byName) return byName[1];
  let category = "general";
  try { category = categoryFor(i); } catch {}
  return KIND_BY_CATEGORY[category] || KIND_BY_CATEGORY.general;
}

/** Значки и подписи видов брони (поле type справочника брони). */
export const ARMOR_KINDS = {
  flak: ["fa-vest", "Флак"], carapace: ["fa-shield", "Панцирная"], mesh: ["fa-border-all", "Сетчатая"], bodyglove: ["fa-user-ninja", "Облегающая"],
  power: ["fa-bolt", "Силовая"], void: ["fa-user-astronaut", "Пустотная"], thermal: ["fa-temperature-high", "Термальная"], primitive: ["fa-hammer", "Примитивная"],
  ork: ["fa-skull", "Орочья"], tau: ["fa-shield-halved", "Тау"], tauSuit: ["fa-user-astronaut", "Скафандр тау"], kroot: ["fa-feather", "Круты"], xenos: ["fa-dna", "Ксеносы"],
};
export const armorKind = (d) => ARMOR_KINDS[d?.type] || ["fa-shield-halved", "Броня"];
