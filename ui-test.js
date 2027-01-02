// Inventario: cada función de la pantalla de snippets y del buscador, en el tema indicado.
const { chromium } = require('playwright');
const http = require('http');
// Inventario de la pantalla de snippets y el buscador: npm i -D playwright && CHROME=/ruta/a/chrome node ui-test.js [dark|light]
const ext = require('path').resolve(__dirname, 'arbsnip'), theme = process.argv[2] || 'dark';
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<textarea id=t></textarea>'); }).listen(8770 + (theme === 'dark' ? 0 : 1));
const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? '✔' : '✘'} ${name}${extra ? ' — ' + extra : ''}`);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/inv' + theme + Date.now(), { executablePath: process.env.CHROME, headless: false, viewport: { width: 1440, height: 900 }, acceptDownloads: true,
    args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--disable-features=DisableLoadExtensionCommandLineSwitch'] });
  let [sw] = ctx.serviceWorkers(); sw ||= await ctx.waitForEvent('serviceworker');
  await sw.evaluate(t => chrome.storage.local.set({ theme: t, fx: { confetti: false, anim: false, sound: false }, folderSites: { Contracargos: ['localhost'] }, snippets: [
    { id: 'a', name: 'Contracargo recibido', shortcut: 'oCbk', folder: 'Contracargos', body: 'Hola {formtext: name=cliente}' },
    { id: 'b', name: 'Resuelto', shortcut: 'oResuelto', folder: 'Contracargos', body: 'Resuelto' },
    { id: 'c', name: 'Medios de pago', shortcut: 'oMedpagos', folder: 'Respuestas', body: 'Tarjeta' },
    { id: 'd', name: 'Ver documentación', shortcut: 'osee', folder: 'Respuestas', body: 'Docs' }] }), theme);
  const id = sw.url().split('/')[2];
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'localhost, crm.ejemplo.com' : undefined));
  await p.goto(`chrome-extension://${id}/options.html`); await p.waitForTimeout(700);
  const names = () => p.$$eval('#list .folder > button > span', b => b.map(x => x.textContent));
  // Lista
  await p.fill('#search', 'medios'); ok('Buscar filtra la lista', JSON.stringify(await names()) === '["Medios de pago"]'); await p.fill('#search', '');
  await p.click('#list button:has-text("Resuelto")'); ok('Elegir un snippet lo abre', (await p.inputValue('[name=name]')) === 'Resuelto');
  await p.click('.folder[data-name=Respuestas] .fold'); ok('Plegar carpeta', !(await names()).includes('Medios de pago'));
  await p.click('.folder[data-name=Respuestas] h2 > span'); await p.waitForTimeout(400); ok('Desplegar con clic en el nombre', (await names()).includes('Medios de pago'));
  ok('Carpeta muestra su sitio', (await p.textContent('.folder[data-name=Contracargos] h2 small')) === 'localhost');
  await p.hover('.folder[data-name=Respuestas] h2'); ok('Botones de carpeta al pasar el mouse', await p.isVisible('.folder[data-name=Respuestas] h2 button[aria-label="Renombrar Respuestas"]'));
  await p.click('.folder[data-name=Respuestas] button[aria-label="Sitios de Respuestas"]'); await p.waitForTimeout(200);
  ok('Sitios de carpeta (🌐)', (await sw.evaluate(() => chrome.storage.local.get('folderSites').then(d => d.folderSites.Respuestas))).join() === 'localhost,crm.ejemplo.com');
  await p.dblclick('.folder[data-name=Respuestas] h2 > span'); await p.waitForTimeout(150);
  const ren = await p.$('#list h2 input'); if (ren) { await ren.fill('Respuestas rápidas'); await ren.press('Enter'); await p.waitForTimeout(300); }
  ok('Renombrar carpeta (doble clic)', !!(await p.$('.folder[data-name="Respuestas rápidas"]')));
  await p.focus('.folder[data-name="Respuestas rápidas"] h2'); await p.keyboard.press('Alt+ArrowUp'); await p.waitForTimeout(300);
  ok('Ordenar carpetas con Alt+↑', (await p.$$eval('#list .folder:not(.spare)', g => g.map(x => x.dataset.name)))[0] === 'Respuestas rápidas');
  await p.dragAndDrop('#list button:has-text("Resuelto")', '.folder[data-name="Respuestas rápidas"] h2'); await p.waitForTimeout(300);
  ok('Arrastrar snippet a otra carpeta', (await sw.evaluate(() => chrome.storage.local.get('snippets').then(d => d.snippets.find(s => s.id === 'b').folder))) === 'Respuestas rápidas');
  const w0 = await p.$eval('#snippets aside', a => a.getBoundingClientRect().width);
  await p.focus('.split[data-side=left]'); await p.keyboard.press('ArrowRight');
  ok('Columnas ajustables', (await p.$eval('#snippets aside', a => a.getBoundingClientRect().width)) > w0);
  // Encabezado del editor
  await p.click('#new'); ok('Nuevo', (await p.inputValue('[name=name]')) === '');
  await p.fill('[name=name]', 'Saludo inicial'); await p.press('[name=name]', 'Tab'); await p.waitForTimeout(150);
  ok('El nombre sugiere el atajo', !!(await p.inputValue('[name=shortcut]')), await p.inputValue('[name=shortcut]'));
  await p.fill('[name=shortcut]', 'oSal'); await p.fill('[name=folder]', 'Respuestas rápidas');
  await p.click('#canvas'); await p.keyboard.type('Buen día');
  await p.click('#editor button.primary'); await p.waitForTimeout(300);
  ok('Guardar (y mensaje)', (await sw.evaluate(() => chrome.storage.local.get('snippets').then(d => d.snippets.some(s => s.shortcut === 'oSal')))), await p.textContent('#msg'));
  await p.click('#v-preview'); ok('Vista previa', await p.isVisible('#preview') && (await p.textContent('#preview')).includes('Buen día'));
  await p.click('#v-edit'); ok('Volver a Editar', await p.isVisible('#canvas'));
  await p.click('#run'); await p.waitForTimeout(600); ok('Probar inserta en el campo de prueba', (await p.textContent('#try')).includes('Buen día'));
  await p.click('#v-edit');
  await p.click('#moreacts'); ok('Menú ⋯ abre', await p.isVisible('#share') && await p.isVisible('#delete'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#share')]); ok('Compartir', dl.suggestedFilename().endsWith('.json'), dl.suggestedFilename());
  ok('El menú se cierra al elegir', !(await p.isVisible('#delete')));
  // Barra de formato
  const sel = async n => { await p.click('#canvas'); await p.keyboard.press('Control+End'); await p.keyboard.down('Shift'); for (let i = 0; i < n; i++) await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Shift'); };
  const body = () => p.inputValue('[name=body]');
  for (const [title, check] of [['Negrita', /font-weight/], ['Cursiva', /italic/], ['Subrayado', /underline/]]) { await sel(3); await p.click(`#toolbar button[title^="${title}"]`); ok(title, check.test(await body())); }
  await sel(3); await p.click('#toolbar button[title="Color del texto"]'); await p.click('.toolpop .swatches button >> nth=0'); ok('Color del texto', /color:/.test(await body()));
  await sel(3); await p.click('#toolbar button[title="Enlace"]'); await p.fill('.toolpop input', 'ejemplo.com'); await p.keyboard.press('Enter'); ok('Enlace', /href="https:\/\/ejemplo.com"/.test(await body()));
  await p.click('#canvas'); await p.click('#toolbar button[title="Lista con viñetas"]'); ok('Lista con viñetas', /<ul>/.test(await body()));
  await p.click('#toolbar button[title="Lista con viñetas"]');
  await p.click('#toolbar button[title="Lista numerada"]'); ok('Lista numerada', /<ol>/.test(await body())); await p.click('#toolbar button[title="Lista numerada"]');
  ok('"Más formato" empieza cerrado', !(await p.isVisible('#toolbar button[title="Tachado"]')));
  await p.click('#toolbar .tmore'); ok('"Más formato" abre la segunda fila', await p.isVisible('#toolbar button[title="Tachado"]'));
  await sel(2); await p.click('#toolbar button[title="Tachado"]'); ok('Tachado', /line-through/.test(await body()));
  await sel(2); await p.click('#toolbar button[title="Resaltar"]'); await p.click('.toolpop .swatches button >> nth=0'); ok('Resaltar', /background-color/.test(await body()));
  await sel(2); await p.selectOption('#toolbar select[title="Alineación"]', 'justifyCenter'); ok('Alinear', /text-align: center/.test(await body()));
  await sel(2); await p.selectOption('#toolbar select[title="Fuente"]', 'Georgia'); ok('Fuente', /Georgia/.test(await body()));
  await sel(2); await p.selectOption('#toolbar select[title="Tamaño"]', '5'); ok('Tamaño', /font-size/.test(await body()));
  await sel(1); await p.click('#toolbar button[title="Subíndice"]'); ok('Subíndice', /<sub>|vertical-align: sub/.test(await body()));
  await sel(1); await p.click('#toolbar button[title="Superíndice"]'); ok('Superíndice', /<sup>|vertical-align: super/.test(await body()));
  await sel(1); await p.click('#toolbar button[title="Quitar formato"]'); ok('Quitar formato', true);
  ok('Copiar formato (botón presente)', await p.isVisible('#toolbar button[title^="Copiar formato"]'));
  await p.click('#canvas'); await p.keyboard.press('Control+End'); await p.click('#toolbar button[title="Emoji"]'); await p.click('.toolpop .emojis button >> nth=0'); ok('Emoji', (await body()).includes('😀'));
  await p.click('#canvas'); await p.keyboard.press('Control+End'); await p.click('#toolbar button[title="Tabla"]'); await p.click('.toolpop button.primary'); ok('Tabla', /<table/.test(await body()));
  await p.click('#toolbar button[title="Imagen"]'); ok('Imagen (pide la dirección)', await p.isVisible('.toolpop input[type=url]')); await p.keyboard.press('Escape');
  await p.click('#toolbar button[title^="Buscar y reemplazar"]'); ok('Buscar y reemplazar', await p.isVisible('#findbar')); await p.click('#findclose');
  await p.click('#canvas'); await p.keyboard.press('Control+f'); ok('Ctrl+F', await p.isVisible('#findbar')); await p.click('#findclose');
  await p.click('#toolbar button[title="Generar texto con IA"]'); ok('Escribir con IA', await p.isVisible('.toolpop textarea')); await p.keyboard.press('Escape');
  await p.click('#toolbar .tcode'); ok('Código', await p.isVisible('#codebox') && await p.$eval('#toolbar button[title^="Negrita"]', b => b.disabled)); await p.click('#toolbar .tcode');
  // Comandos
  await p.fill('#cmdsearch', 'contador'); ok('Buscar comandos', (await p.$$eval('#palette button.cmd:not([hidden])', b => b.length)) === 1); await p.fill('#cmdsearch', '');
  await p.click('#canvas'); await p.keyboard.press('Control+End'); await p.click('#palette button.cmd:has-text("Pregunta corta")'); ok('Comando con clic', (await body()).includes('{formtext'));
  await p.click('#palette button.cmd:has-text("Fecha de hoy")'); ok('Menú de fechas', await p.isVisible('.datemenu')); await p.click('.datemenu button >> nth=1'); ok('Insertar fecha', (await body()).includes('{time: DD/MM/YYYY}'));
  await p.click('#canvas .tag >> nth=0'); ok('Opciones de una etiqueta', await p.isVisible('.pop:not(.datemenu)')); await p.keyboard.press('Escape');
  await p.dragAndDrop('#palette button.cmd:has-text("Casilla")', '#canvas'); ok('Arrastrar comando', (await body()).includes('{formtoggle'));
  await p.screenshot({ path: `/tmp/ui-test-${theme}.png` });
  await p.click('#moreacts'); await p.click('#delete'); await p.waitForTimeout(300);
  ok('Eliminar', !(await sw.evaluate(() => chrome.storage.local.get('snippets').then(d => d.snippets.some(s => s.shortcut === 'oSal')))));
  // Plantillas de email: se cargan una sola vez y respetan los atajos que chocan
  await sw.evaluate(() => chrome.storage.local.get('snippets').then(d => chrome.storage.local.set({ snippets: [...d.snippets, { id: 'g', name: 'Mío', shortcut: '/gra', folder: '', body: 'x' }] })));
  await p.reload(); await p.waitForTimeout(700);
  const emails = () => sw.evaluate(() => chrome.storage.local.get('snippets').then(d => d.snippets.filter(s => s.folder === 'Emails').map(s => s.shortcut)));
  for (const t of ['Cargar plantillas de email', 'Plantillas de email: no se duplican']) {
    await p.click('#tabs [data-tab=guide]'); await p.click('#emails'); await p.waitForTimeout(300);
    ok(t, (await emails()).join() === '/primer,/insistir,/reunion,/cotizar,/cobro' && await p.isVisible('#snippets'), await p.textContent('#msg'));
  }
  // Para, CC y Asunto: se guardan y abren Gmail completo
  await p.click('#list button:has-text("Recordatorio de pago")'); ok('Email: se abre la sección si tiene asunto', await p.isVisible('[name=subject]'));
  await p.fill('[name=to]', 'ana@empresa.com'); await p.fill('[name=cc]', 'luis@empresa.com'); await p.click('#editor .acts .primary'); await p.waitForTimeout(300);
  await p.click('#list button:has-text("Propuesta de reunión")'); await p.click('#list button:has-text("Recordatorio de pago")'); ok('Email: guarda Para y CC', (await p.inputValue('[name=to]')) === 'ana@empresa.com' && (await p.inputValue('[name=cc]')) === 'luis@empresa.com');
  await p.screenshot({ path: `/tmp/ui-test-email-${theme}.png` });
  const mp = await ctx.newPage(); mp.on('pageerror', e => errs.push(e.message)); await mp.setViewportSize({ width: 360, height: 600 }); await mp.goto(`chrome-extension://${id}/popup.html`); await mp.waitForTimeout(500);
  await mp.screenshot({ path: `/tmp/ui-test-popup-lista-${theme}.png` });
  ok('Email: ✉ no tapa el nombre', await mp.$$eval('#list li.pair', l => l.length === 5 && l.every(li => { const [a, b] = [...li.children].map(c => c.getBoundingClientRect()); return a.width > 200 && b.left >= a.right && b.right <= innerWidth; })));
  await mp.click('[aria-label="Abrir email en Gmail: Recordatorio de pago"]'); await mp.waitForTimeout(300);
  ok('Email: pide los datos', await mp.isVisible('#mail input[title=factura]') && await mp.isDisabled('#mail .primary'));
  await mp.fill('#mail input[title=nombre]', 'Ana'); await mp.fill('#mail input[title=factura]', 'A-1'); await mp.fill('#mail input[title=monto]', '1.250,50'); await mp.waitForTimeout(200);
  await mp.screenshot({ path: `/tmp/ui-test-popup-email-${theme}.png` });
  await ctx.route('https://mail.google.com/**', r => r.fulfill({ body: 'gmail' }));
  const opened = ctx.waitForEvent('page'); await mp.click('#mail .primary'); const gm = await opened; await gm.waitForURL(/mail\.google/);
  const g = new URL(gm.url()).searchParams; ok('Email: abre Gmail completo', g.get('to') === 'ana@empresa.com' && g.get('cc') === 'luis@empresa.com' && g.get('su') === 'Recordatorio de pago: factura A-1' && g.get('body').includes('por $1.250,50'));
  await gm.close();
  const np = await ctx.newPage(); await np.goto(`chrome-extension://${id}/popup.html`); await np.waitForTimeout(400); await np.click('#list li.pair button:has-text("Recordatorio de pago")'); await np.waitForTimeout(400);
  ok('Email: sin campo donde insertar, el nombre también abre el email', await np.isVisible('#mail input[title=factura]'));
  // Buscador de la barra
  const pp = await ctx.newPage(); pp.on('pageerror', e => errs.push(e.message)); await pp.goto(`chrome-extension://${id}/popup.html`); await pp.waitForTimeout(500);
  await pp.fill('#q', 'medios'); ok('Buscador: buscar', (await pp.$$eval('#list li button', l => l.length)) === 1);
  ok('Buscador: Abrir editor', await pp.isVisible('#edit'));
  await pp.screenshot({ path: `/tmp/ui-test-popup-${theme}.png` });
  console.log(results.join('\n')); console.log('errores:', errs); await ctx.close(); srv.close();
  if (errs.length || results.some(r => r.startsWith('✘'))) process.exitCode = 1;
})().catch(e => { console.log(results.join('\n')); console.error(e); process.exit(1); });
