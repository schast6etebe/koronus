import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {characterSheetTheme,displayedCharacterPortrait} from '../character/scripts/themes.mjs';

const careers=[
  ['Вольный торговец','rogue-trader','gothic'],
  ['Архимилитант','arch-militant','gothic'],
  ['Пустотный волк','void-master','gothic'],
  ['Эксплоратор','explorator','gothic'],
  ['Миссионер','missionary','gothic'],
  ['Сенешаль','seneschal','gothic'],
  ['Навигатор','navigator','gothic'],
  ['Великий астропат','astropath','gothic'],
  ['Орксар','ork','ork'],
  ['Круут-наёмник','kroot','kroot'],
  ['Воин Огня тау','tau','tau'],
];

test('All eleven careers have unique visual identities and bundled illustrated portraits',()=>{
  const ids=new Set();
  for(const [career,slug,themeId] of careers){
    const theme=characterSheetTheme(career);
    assert.equal(theme.id,themeId);
    assert.equal(theme.career,slug);
    assert.equal(theme.placeholder,`systems/koronus/character/assets/career-portraits/${slug}.webp`);
    assert.ok(theme.heading&&theme.tagline&&theme.brand&&theme.icon);
    const portrait=resolve(dirname(fileURLToPath(import.meta.url)),`../character/assets/career-portraits/${slug}.webp`);
    assert.ok(existsSync(portrait),`${career}: portrait asset missing`);
    ids.add(theme.placeholder);
  }
  assert.equal(ids.size,11);
});

test('Placeholder portrait updates when a player changes career',()=>{
  const ork=characterSheetTheme('Орксар'),navigator=characterSheetTheme('Навигатор');
  assert.equal(displayedCharacterPortrait('icons/svg/mystery-man.svg',ork),ork.placeholder);
  assert.equal(displayedCharacterPortrait(ork.placeholder,navigator),navigator.placeholder);
  assert.equal(displayedCharacterPortrait('systems/koronus/character/assets/ork-placeholder.svg',navigator),navigator.placeholder);
  assert.equal(displayedCharacterPortrait('systems/koronus/character/assets/captain-placeholder.webp',navigator),navigator.placeholder);
});

test('Custom player portraits are never replaced by a career illustration',()=>{
  for(const [name] of careers){
    const theme=characterSheetTheme(name);
    assert.equal(displayedCharacterPortrait('worlds/my-campaign/portraits/hero.webp',theme),'worlds/my-campaign/portraits/hero.webp');
  }
  const generic=characterSheetTheme('');
  assert.equal(generic.career,'');
  assert.equal(generic.placeholder,'systems/koronus/character/assets/captain-placeholder.webp');
});
