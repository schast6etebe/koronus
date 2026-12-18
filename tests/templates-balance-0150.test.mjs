import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
const walk=d=>readdirSync(d).flatMap(n=>{if(n==='node_modules'||n.startsWith('.'))return [];const p=join(d,n);return statSync(p).isDirectory()?walk(p):p.endsWith('.hbs')?[p]:[];});
// 0.150.0: в 0.148.2 потерялся {{/if}} и лист персонажа перестал открываться — шаблоны должны быть сбалансированы.
test('в каждом шаблоне .hbs блоки {{#…}} и {{/…}} закрыты',()=>{
  for(const f of walk(new URL('..',import.meta.url).pathname)){
    const s=readFileSync(f,'utf8').replace(/\{\{!--[\s\S]*?--\}\}/g,'');
    const open=(s.match(/\{\{#(if|unless|each|with)\b/g)||[]).length,close=(s.match(/\{\{\/(if|unless|each|with)\}\}/g)||[]).length;
    assert.equal(open,close,`${f}: открыто ${open}, закрыто ${close}`);
  }
});
