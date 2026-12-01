import {stormEffects} from './storm-model.mjs';
import {confirmedOriginChoice} from './catalog.mjs';
import {linkedActors} from '../factions/scripts/model.mjs';

export function originProfitBonus(actor){
  const choice=actor?.getFlag?.('koronus','originSelections')?.lureOfTheVoid?.path;
  return stormEffects(actor).profit+(confirmedOriginChoice(actor,'homeWorld')==='Аристократия'?1:0)
    +(confirmedOriginChoice(actor,'lureOfTheVoid')==='Зов долга'&&choice==='dynasty'?1:0)
    -(confirmedOriginChoice(actor,'lureOfTheVoid')==='Зов долга'&&choice==='humanity'?1:0)
    -(confirmedOriginChoice(actor,'trialsAndTravails')==='Бедствие'?1:0)
    -(confirmedOriginChoice(actor,'career')==='Навигатор'&&actor?.getFlag?.('koronus','originSelections')?.career?.house==='shrouded'?1:0);
}
export function dynastyOriginProfit(data,actorLookup){
  return linkedActors(data||{}).reduce((sum,id)=>sum+originProfitBonus(actorLookup?.(id)),0);
}

export function dynastyOriginShips(data,actorLookup){
 const actors=linkedActors(data||{}).map(id=>actorLookup?.(id)).filter(Boolean);
 return {points:actors.reduce((sum,actor)=>sum+stormEffects(actor).shipPoints,0),noConversion:actors.some(actor=>confirmedOriginChoice(actor,'homeWorld')==='Династия')};
}
