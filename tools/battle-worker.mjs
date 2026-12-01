// Поток для кампании: принимает {id, sides, opts}, отвечает итогом боя на настоящем движке.
import { parentPort } from 'node:worker_threads';
const { fight } = await import('./battle-core.mjs');
parentPort.on('message', async ({ id, sides, opts }) => {
  try { parentPort.postMessage({ id, result: await fight(sides, opts || {}) }); }
  catch (e) { parentPort.postMessage({ id, error: String(e?.stack || e) }); }
});
parentPort.postMessage({ ready: true });
