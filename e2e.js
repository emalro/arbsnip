// Pruebas en Chrome real: npm i -D playwright && CHROME=/ruta/a/chrome node e2e.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ext = require('path').resolve(__dirname, 'arbsnip');
const pages = {
  '/blank': `<iframe id=f></iframe><script>const d=f.contentDocument;d.body.contentEditable=true;</script>`,
  '/email': `<input type=email id=e>`,
  '/discard': `<div contenteditable id=c></div><pre id=log></pre><script>let t='';const show=()=>{log.textContent=t;c.textContent='';};c.addEventListener('keydown',e=>{if(e.key==='Backspace'){e.preventDefault();t=t.slice(0,-1);show();}});c.addEventListener('input',e=>{t+=e.data||'';show();});</script>`,
  '/split': `<div contenteditable id=c><b>x</b></div>`,
};
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(pages[q.url] || ''); }).listen(8765);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: process.env.CHROME, headless: false,
    args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'] });
  let [sw] = ctx.serviceWorkers(); sw ||= await ctx.waitForEvent('serviceworker');
  await sw.evaluate(() => chrome.storage.local.set({ snippets: [{ id: 't', name: 'T', shortcut: '/zz', body: 'Hola mundo', folder: '' }], fx: { off: true } }));
  const res = {};
  const p = await ctx.newPage();
  for (const [name, setup] of Object.entries({
    blank: async () => { await p.goto('http://localhost:8765/blank'); const f = p.frames()[1]; await f.click('body'); return () => f.evaluate(() => document.body.innerText); },
    email: async () => { await p.goto('http://localhost:8765/email'); await p.click('#e'); return () => p.inputValue('#e'); },
    discard: async () => { await p.goto('http://localhost:8765/discard'); await p.click('#c'); return () => p.textContent('#log'); },
    split: async () => { await p.goto('http://localhost:8765/split'); await p.click('#c'); await p.keyboard.press('End'); return () => p.evaluate(() => c.innerText); },
  })) {
    const read = await setup(); await p.waitForTimeout(300);
    await p.keyboard.type('a/zz', { delay: 40 }); await p.waitForTimeout(700);
    res[name] = JSON.stringify(await read());
  }
  console.log(res);
  if (Object.values(res).some(v => !v.endsWith(`Hola mundo"`))) process.exitCode = 1; await ctx.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
// Resultado esperado: cada caso termina en "...Hola mundo".
