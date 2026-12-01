import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync('.check/seed.json', 'utf8'));
if (process.env.NOFX) seed.project.shots.forEach((s) => { const keep = process.env.NOFX.split(','); s.fx = Object.fromEntries(Object.entries(s.fx).filter(([k]) => keep.includes(k))); });
if (process.env.ONLY) seed.project.shots.forEach((s) => { s.fx.effects = [{ id: process.env.ONLY, amount: 0.65 }]; });
const chrome = spawn('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
    const page = list.find((t) => t.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch { /* not up yet */ }
  await sleep(250);
}
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); writeFileSync(`.check/${name}.jpg`, Buffer.from(r.data, 'base64')); };

await send('Page.enable');
await send('Performance.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'http://localhost:4719/' });
await sleep(1500);
await evaluate(`localStorage.clear(); localStorage.setItem('hina.introSeen','true'); localStorage.setItem('hina.mode','"cinema"'); localStorage.setItem('hina.cinema', ${JSON.stringify(JSON.stringify([seed.project]))}); localStorage.setItem('hina.cinema.active','"test"'); true`);
await send('Page.reload');
await sleep(4000);
await shot('studio');
console.log('play button:', await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Play animatic')); if(!b) return 'missing'; b.click(); return 'clicked'; })()`));
await evaluate(`window.__f=[]; (function loop(t){ window.__f.push(t); requestAnimationFrame(loop); })(performance.now()); true`);
const t0 = Date.now();
const stamps = [];
for (let i = 0; i < (process.env.PERF ? 0 : 18); i++) {
  await sleep(Math.max(0, 1500 + i * 600 - (Date.now() - t0)));
  const time = await evaluate(`document.querySelector('[aria-label="Animatic player"] .font-mono.text-xs')?.textContent`);
  await shot(`play-${String(i).padStart(2, '0')}`);
  stamps.push(`${i}:${time}`);
}
if (process.env.PERF) { await sleep(9000); await shot('perf-end'); }
const metrics = Object.fromEntries((await send('Performance.getMetrics')).metrics.filter((m) => /Duration|Count/.test(m.name)).map((m) => [m.name, Math.round(m.value * 1000) / 1000]));
console.log('metrics', JSON.stringify(metrics));
const stats = await evaluate(`(() => { const f=window.__f; const d=f.slice(1).map((t,i)=>t-f[i]); d.sort((a,b)=>a-b); return { frames:f.length, avg:(f[f.length-1]-f[0])/(f.length-1), p95:d[Math.floor(d.length*0.95)], max:d[d.length-1], over50:d.filter(x=>x>50).length }; })()`);
console.log('timecodes', stamps.join(' | '));
console.log('frame stats ms', JSON.stringify(stats));
console.log('errors', JSON.stringify(errors.slice(0, 10)));
ws.close();
chrome.kill();
process.exit(0);
