import { launchInBattle } from './cdp-lib.mjs';
const h = await launchInBattle(9267);
try {
  await h.sleep(1000);
  await h.evalMain(`window.__blurs = []; window.addEventListener('blur', e => window.__blurs.push({ t: Math.round(performance.now()), target: e.target === window ? 'WINDOW' : (e.target.tagName + '.' + e.target.className), trusted: e.isTrusted, hasFocus: document.hasFocus() }), true); window.addEventListener('blur', e => window.__blurs.push({ t: Math.round(performance.now()), bubbleTarget: e.target === window ? 'WINDOW' : e.target.tagName }), false);`);
  await h.sleep(25000);
  console.log('BLUR EVENTS in 25s passive:', JSON.stringify(await h.evalMain(`window.__blurs`)));
} catch (e) { console.error('ERR', e.message); } finally { h.ws.close(); h.chrome.kill(); process.exit(0); }