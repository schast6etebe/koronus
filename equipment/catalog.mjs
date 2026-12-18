import { FEATURES, FEATURE_BY_ID, DESCRIPTIVE_ITEMS } from "../features/catalog.mjs";
import { generalCategory } from "./categories/general.mjs";
import { toolsCategory } from "./categories/tools.mjs";
import { drugsCategory } from "./categories/drugs.mjs";
import { wearablesCategory } from "./categories/wearables.mjs";
import { STORM_EQUIPMENT, STORM_EQUIPMENT_BY_ID } from './storm-catalog.mjs';
import { ADDITIONAL_EQUIPMENT, ADDITIONAL_EQUIPMENT_BY_ID } from './additional-catalog.mjs';
export {STORM_EQUIPMENT,STORM_EQUIPMENT_BY_ID} from './storm-catalog.mjs';
export {ADDITIONAL_EQUIPMENT,ADDITIONAL_EQUIPMENT_BY_ID} from './additional-catalog.mjs';
export const EQUIPMENT_CATEGORIES = [
  generalCategory,
  toolsCategory,
  drugsCategory,
  wearablesCategory,
  {id:'ammunition',name:'Боеприпасы',description:'Запас при персонаже. При перезарядке патроны, гранаты и ракеты списываются отсюда; заряженный магазин показан на карточке оружия.',features:[],descriptive:[]},
];
export function categoryFor(item) {
  if(ADDITIONAL_EQUIPMENT_BY_ID[item.profileId]) return ADDITIONAL_EQUIPMENT_BY_ID[item.profileId].category;
  if(STORM_EQUIPMENT_BY_ID[item.profileId]) return STORM_EQUIPMENT_BY_ID[item.profileId].category;
  const id =
    item.profileId || item.features?.find((f) => f.id !== "custom")?.id;
  return (
    EQUIPMENT_CATEGORIES.find(
      (c) => c.features.includes(id) || c.descriptive.includes(item.profileId),
    )?.id ||
    item.category ||
    "general"
  );
}
export const qualityApplies = (item) =>
  categoryFor(item) === "wearable" &&
  item.features?.some((f) => f.id === "photoVisor");
export function catalogFor(category) {
  const c =
    EQUIPMENT_CATEGORIES.find((c) => c.id === category) || generalCategory;
  return [
    ...FEATURES.filter((d) => c.features.includes(d.id)).map((d) => ({
      id: d.id,
      name: d.itemName,
      description: d.descriptionRu,
      page: d.source.page,
      book: "Базовая книга",
    })),
    ...DESCRIPTIVE_ITEMS.filter(([id]) => c.descriptive.includes(id)).map(
      ([id, name]) => ({
        id,
        name,
        description: "Описание предмета; числовые бонусы не добавляются.",
        page: null,
        book: "Базовая книга",
      }),
    ),
    ...STORM_EQUIPMENT.filter(d=>d.category===c.id).map(d=>({id:d.id,name:d.name,book:d.source.book,table:d.source.table,description:`${FEATURE_BY_ID[d.id]?.descriptionRu||d.notes||'Шаблон предмета из дополнения.'} · ${d.source.book}, таблица ${d.source.table} · ${d.availability}`,page:null})),
    ...ADDITIONAL_EQUIPMENT.filter(d=>d.category===c.id).map(d=>({id:d.id,name:d.name,book:d.source.book,table:d.source.table,description:`${FEATURE_BY_ID[d.id]?.descriptionRu||d.notes||'Шаблон предмета из дополнения.'} · ${d.source.book}, таблица ${d.source.table} · ${d.availability}`,page:null})),
  ];
}
export function parametersFor(item) {
  const ids = item.features?.filter((f) => f.enabled).map((f) => f.id) || [],
    has = (id) => ids.includes(id);
  return {
    hood: has("nightCloak"),
    anchored: has("harness"),
    thrusters: has("selenite"),
    sensorRange: has("screamer"),
    kilograms: has("demolition"),
    spareCylinders: Object.keys(item.resources || {}).includes("air"),
    spareBatteries:
      Object.values(item.resources || {}).some((r) => r.rate) &&
      !has("stummer") &&
      !Object.keys(item.resources || {}).includes("air"),
    quality: qualityApplies(item),
  };
}
