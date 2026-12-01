// Foundry v14 Dynamic Token Ring options for tactical squads only.
// Visual presentation is independent of movement, hex size and squad statistics.
export const FACTION_RING_COLORS = Object.freeze({
  rt1: '#d5aa62', rt2: '#d5aa62', rt3: '#d5aa62',
  orks: '#6fbc45', chaos: '#bb4556'
});

export function ringForFaction(faction, portrait) {
  // Жетоны системы уже круглые и с кольцом в самой картинке (0.69) — кольцо Foundry не нужно.
  if(['traders/','relations/','tokens/','roster/'].some(d=>portrait?.startsWith(`systems/koronus/battle/assets/${d}`)))return {enabled:false};
  const color = FACTION_RING_COLORS[faction] || '#c0b9a7';
  const background = faction === 'orks' ? '#172b19' : faction === 'chaos' ? '#2c1019' : '#18231f';
  const ring = {enabled:1, colors:{ring:color,background}, subject:{scale:0.84}};
  if(typeof portrait === 'string' && portrait.trim()) ring.subject.texture = portrait;
  return ring;
}
