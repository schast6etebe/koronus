import test from 'node:test';import assert from 'node:assert/strict';
import {navigatorIcon,BOOK_LABELS} from '../navigator/icons.mjs';
import {NAVIGATOR_POWERS} from '../navigator/catalog.mjs';
test('у каждой силы навигатора есть значок и известная книга',()=>{
 for(const p of NAVIGATOR_POWERS){assert.match(navigatorIcon(p),/^fa-/);assert.ok(BOOK_LABELS[p.book],p.id);}
 assert.match(navigatorIcon({mode:'x'}),/^fa-/);
});
