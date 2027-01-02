// Pruebas en Chrome real: npm i -D playwright && CHROME=/ruta/a/chrome node e2e.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const ext = require('path').resolve(__dirname, 'arbsnip');
const pages = {
  '/blank': `<iframe id=f></iframe><script>const d=f.contentDocument;d.body.contentEditable=true;</script>`,
  '/email': `<input type=email id=e>`,
  '/discard': `<div contenteditable id=c></div><pre id=log></pre><script>let t='';const show=()=>{log.textContent=t;c.textContent='';};c.addEventListener('keydown',e=>{if(e.key==='Backspace'){e.preventDefault();t=t.slice(0,-1);show();}});c.addEventListener('input',e=>{t+=e.data||'';show();});</script>`,
  // Imita el campo de escritura de Google Docs: ignora inserciones que no sean teclas, acepta "pegar" y Retroceso con keyCode.
  '/docs': `<div class=kix-cursor-caret style="position:absolute;left:100px;top:100px;height:20px;width:2px"></div><pre id=log></pre><iframe class=docs-texteventtarget-iframe style="position:absolute;left:-9999px;width:1px;height:1px"></iframe><script>
    const d=document.querySelector('iframe').contentDocument;d.body.contentEditable=true;let t='';const show=()=>{log.textContent=t;d.body.textContent='';};
    d.addEventListener('keydown',e=>{if(e.keyCode===8){e.preventDefault();t=t.slice(0,-1);show();}});
    d.addEventListener('input',e=>{if(e.data?.length===1)t+=e.data;show();});
    d.addEventListener('paste',e=>{e.preventDefault();t+=e.clipboardData.getData('text/plain');show();});</script>`,
  '/split': `<div contenteditable id=c><b>x</b></div>`,
};
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(pages[q.url] || ''); }).listen(8765);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/prof' + Date.now(), { executablePath: process.env.CHROME, headless: false,
    args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'] });
  let [sw] = ctx.serviceWorkers(); sw ||= await ctx.waitForEvent('serviceworker');
  await sw.evaluate(() => chrome.storage.local.set({ snippets: [{ id: 't', name: 'T', shortcut: '/zz', body: 'Hola mundo', folder: '' }, { id: 'f', name: 'F', shortcut: '/ff', body: '{formtext: name=n; default=Ana} ', folder: '' }], fx: { off: true } }));
  const res = {};
  const p = await ctx.newPage();
  for (const [name, setup] of Object.entries({
    blank: async () => { await p.goto('http://localhost:8765/blank'); const f = p.frames()[1]; await f.click('body'); return () => f.evaluate(() => document.body.innerText); },
    email: async () => { await p.goto('http://localhost:8765/email'); await p.click('#e'); return () => p.inputValue('#e'); },
    discard: async () => { await p.goto('http://localhost:8765/discard'); await p.click('#c'); return () => p.textContent('#log'); },
    docs: async () => { await p.goto('http://localhost:8765/docs'); await p.frames()[1].focus('body'); return () => p.textContent('#log'); },
    docsForm: async () => { await p.goto('http://localhost:8765/docs'); await p.frames()[1].focus('body'); await p.keyboard.type('a/ff', { delay: 40 }); await p.waitForTimeout(700); await p.keyboard.press('Enter'); await p.waitForTimeout(500); return () => p.textContent('#log'); },
    split: async () => { await p.goto('http://localhost:8765/split'); await p.click('#c'); await p.keyboard.press('End'); return () => p.evaluate(() => c.innerText); },
  })) {
    const read = await setup(); await p.waitForTimeout(300);
    await p.keyboard.type('a/zz', { delay: 40 }); await p.waitForTimeout(700);
    res[name] = JSON.stringify(await read());
  }
  // Ventana de Gmail simulada: destinatarios plegados, CC oculto, y las direcciones pasan a contacto al salir del campo.
  const win = id => `<div class=dialog id=${id}><div class=aoD tabindex=1>Destinatarios</div><div class=rcpt hidden><div name=to><input peoplekit-id=1></div><span role=link>Cc</span><span role=link>Cco</span><div name=cc hidden><input peoplekit-id=2></div></div><input name=subjectbox><div contenteditable=true g_editable=true role=textbox style="min-height:40px"></div></div>`;
  await ctx.route('https://mail.google.com/**', r => r.fulfill({ contentType: 'text/html', body: `<meta charset=utf-8>${win('uno')}${win('dos')}<script>
    for (const d of document.querySelectorAll('.dialog')) {
      const q = s => d.querySelector(s);
      q('.aoD').onfocus = () => { q('.rcpt').hidden = false; q('.aoD').hidden = true; };
      q('[role=link]').onclick = () => { q('[name=cc]').hidden = false; };
      for (const i of d.querySelectorAll('[peoplekit-id]')) i.onblur = () => { for (const v of i.value.split(',').map(v => v.trim()).filter(Boolean)) { const c = document.createElement('b'); c.textContent = v; i.before(c); } i.value = ''; };
    }</script>` }));
  await sw.evaluate(() => chrome.storage.local.set({ snippets: [{ id: 'm', name: 'M', shortcut: '/mm', folder: '', rich: 'html', body: '<b>Hola</b> {formtext: name=n; default=Ana}', to: 'a@x.com, b@x.com', cc: 'c@x.com', subject: 'R&D {=n}' }] }));
  await p.goto('https://mail.google.com/mail/'); await p.click('#dos [g_editable]'); await p.waitForTimeout(300);
  await p.keyboard.type('/mm', { delay: 40 }); await p.waitForTimeout(700); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  const readMail = id => p.evaluate(id => { const q = s => document.querySelector('#' + id + ' ' + s), chips = k => [...document.querySelectorAll(`#${id} [name=${k}] b`)].map(b => b.textContent).join(); return [chips('to'), chips('cc'), q('[name=subjectbox]').value, q('[g_editable]').innerHTML.replace(/&nbsp;/g, ' ')].join('|'); }, id);
  const gmail = [await readMail('dos'), await readMail('uno')];
  console.log('gmail', gmail);
  if (gmail[0] !== 'a@x.com,b@x.com|c@x.com|R&D Ana|<b>Hola</b> Ana' || gmail[1] !== '|||') process.exitCode = 1;
  // En una respuesta (asunto oculto) va solo el cuerpo.
  await p.reload(); await p.evaluate(() => { document.querySelector('#uno [name=subjectbox]').hidden = true; }); await p.click('#uno [g_editable]'); await p.waitForTimeout(300);
  await p.keyboard.type('/mm', { delay: 40 }); await p.waitForTimeout(700); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  const answer = await readMail('uno'); console.log('respuesta', answer);
  if (answer !== '|||<b>Hola</b> Ana') process.exitCode = 1;
  console.log(res);
  if (Object.values(res).some(v => !v.endsWith(`Hola mundo"`))) process.exitCode = 1; await ctx.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
// Resultado esperado: cada caso termina en "...Hola mundo".
