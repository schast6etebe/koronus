// node --experimental-vm-modules tools/check-modules.mjs
// Linking is essential: node --check alone misses invalid named imports.
import vm from 'node:vm';
import fs from 'node:fs/promises';
const modules=new Map();
async function get(url){
 if(!modules.has(url))modules.set(url,new vm.SourceTextModule(await fs.readFile(new URL(url),'utf8'),{identifier:url}));
 return modules.get(url);
}
const entry=await get(new URL('../main.mjs',import.meta.url).href);
await entry.link(async(specifier,ref)=>get(new URL(specifier,ref.identifier).href));
console.log(`Linked ${modules.size} browser modules: all static imports and named exports resolve.`);
