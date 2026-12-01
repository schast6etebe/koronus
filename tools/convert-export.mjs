// Convert one exported Foundry document JSON. Never modify the input.
import fs from 'node:fs';
import {actorTypes,itemTypes} from '../core/catalog.mjs';
const [src,dst]=process.argv.slice(2);
if(!src||!dst)throw Error('node tools/convert-export.mjs input.json new-output.json');
const doc=JSON.parse(fs.readFileSync(src,'utf8'));
const scopes={'galactic-warfare-character-sheet':'character','galactic-warfare-dynasties':'factions','galactic-warfare-tactical':'battle'};
function convert(node){
 if(!node||typeof node!=='object')return;
 if(node.flags){
  for(const key of Object.keys(scopes)){
   const old=node.flags[key];if(!old)continue;
   node.flags.koronus??={};
   for(const [k,v] of Object.entries(old)){
    if(Object.hasOwn(node.flags.koronus,k))throw Error('Пересечение флагов: '+k);
    node.flags.koronus[k]=v;
   }
   delete node.flags[key];
  }
  if(node.flags.core?.sheetClass?.includes('galactic-warfare'))delete node.flags.core.sheetClass;
 }
 for(const [k,v] of Object.entries(node)){
  if(typeof v!=='string'){convert(v);continue;}
  for(const [id,dir] of Object.entries(scopes)){
   const prefix='modules/'+id+'/';
   if(v.startsWith(prefix))node[k]='systems/koronus/'+dir+'/'+v.slice(prefix.length);
  }
 }
}
convert(doc);
if(doc.items||doc.prototypeToken){
 if(doc.flags?.koronus?.unit)doc.type='unit';
 if(!Object.hasOwn(actorTypes,doc.type))throw Error('Тип персонажа требует ручного переноса: '+doc.type);
 const unknown=(doc.items||[]).filter(i=>!Object.hasOwn(itemTypes,i.type)).map(i=>i.name+' ('+i.type+')');
 if(unknown.length)throw Error('Требуется ручной перенос вложенных предметов: '+unknown.join(', '));
}
if(doc._stats){doc._stats.systemId='koronus';doc._stats.systemVersion='0.2.0';}
fs.writeFileSync(dst,JSON.stringify(doc,null,2),{flag:'wx'});
console.log('Сохранено: '+dst);

