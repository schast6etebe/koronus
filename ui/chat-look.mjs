// 0.116.0: читаемый чат и выпавшие кубики в каждом сообщении с бросками.
// Сообщения получают класс kor-chat (свои цвета, не зависят от темы и модов);
// если Foundry или мод не вывели кубики, под текстом рисуется строка «Кубики».
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Выпавшие значения броска: [{faces, value, dropped}] по всем кубам формулы. */
export function rollDice(roll){
  const out=[];
  for(const die of roll?.dice||[])for(const r of die.results||[])out.push({faces:Number(die.faces)||0,value:Number(r.result)||0,dropped:r.active===false||!!r.discarded});
  return out;
}
/** HTML-строка «Кубики» для набора бросков сообщения. */
export function diceStrip(rolls){
  const rows=(rolls||[]).filter(r=>r&&Number.isFinite(Number(r.total))).map(r=>{
    const dice=rollDice(r).map(d=>`<span class="kor-die${d.dropped?' kor-die-off':''}${d.faces===100?' kor-die-100':''}" title="к${d.faces}">${d.value}</span>`).join('');
    return `<div class="kor-dice-row"><span class="kor-dice-formula">${esc(r.formula)}</span>${dice}<b class="kor-dice-total">= ${esc(r.total)}</b></div>`;
  });
  return rows.length?`<div class="kor-dice"><div class="kor-dice-title">Кубики</div>${rows.join('')}</div>`:'';
}
globalThis.Hooks?.on?.('renderChatMessageHTML',(message,html)=>{
  const el=html instanceof HTMLElement?html:html?.[0];if(!el)return;
  el.classList.add('kor-chat');
  const rolls=message?.rolls||[];
  if(!rolls.length||el.querySelector('.kor-dice'))return;
  // Штатная карточка броска уже есть — её подсказка с кубиками раскрыта стилем (ui.css), не дублируем.
  if(el.querySelector('.dice-roll'))return;
  const content=el.querySelector('.message-content');if(!content)return;
  content.insertAdjacentHTML('beforeend',diceStrip(rolls));
});
