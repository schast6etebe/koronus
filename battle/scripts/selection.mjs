/** Foundry v14 canvas controls: a ruler tool intercepts clicks until Select Tokens is active. */
export async function restoreTokenSelection(controls=globalThis.ui?.controls){
  if(typeof controls?.activate!=='function') return false;
  await controls.activate({control:'tokens',tool:'select'});
  return true;
}

/** A roster selection must switch from the native ruler before controlling a squad. */
export async function selectTacticalToken(token, controls=globalThis.ui?.controls){
  if(!token) return false;
  await restoreTokenSelection(controls);
  token.control({releaseOthers:true});
  return true;
}
