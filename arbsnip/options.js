const $ = id => document.getElementById(id);
const form = $('editor'), F = form.elements;
let snippets = [], tables = {}, current = null, dirty = false;

const EXAMPLES = [
  { name: 'Saludo', shortcut: '/hola', folder: 'Ejemplos', body: 'Hola {formtext: name=nombre}, ¿cómo estás?\n\nSaludos{cursor}' },
  { name: 'Seguimiento', shortcut: '/seg', folder: 'Ejemplos', body: 'Hola {formtext: name=cliente},\n\nTu pedido es {formmenu: name=estado; en preparación; enviado; entregado}.\n{if: estado = "enviado"}Llega el {time: dddd D [de] MMMM; shift=+3D}.\n{endif}{formtoggle: name=descuento}Te dejamos un 10% en tu próxima compra.\n{endformtoggle}\nGracias.' },
  { name: 'Presupuesto', shortcut: '/pres', folder: 'Ejemplos', body: 'Cantidad: {formtext: name=cantidad; default=1}\nPrecio: ${formtext: name=precio; default=100}\nTotal con IVA: ${=round(cantidad * precio * 1.21, 2)}' },
];
const saveSnippets = () => chrome.storage.local.set({ snippets });
const flash = t => { $('msg').textContent = t; setTimeout(() => ($('msg').textContent = ''), 2500); };
const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

const mailFields = () => ({ to: F.to.value.trim(), cc: F.cc.value.trim(), subject: F.subject.value.trim() });

let folderOrder = [], folderSites = {}, dragged = null, draggedId = null;
async function moveSnippet(id, folder) {
  const s = snippets.find(s => s.id === id);
  if (!s || s.folder === folder) return drawList();
  s.folder = folder;
  if (id === current) F.folder.value = folder; // si no, "Guardar" lo devolvería a la carpeta anterior
  await saveSnippets();
  drawList();
}
async function saveOrder(list) {
  folderOrder = list;
  await chrome.storage.local.set({ folderOrder });
  drawList();
}
async function renameFolder(from, to) {
  if (!to || to === from) return drawList();
  if (snippets.some(s => s.folder === to) && !confirm(`Ya existe la carpeta "${to}". ¿Juntarlas?`)) return drawList();
  for (const s of snippets) if (s.folder === from) s.folder = to;
  if (F.folder.value === from) F.folder.value = to;
  if (folderSites[from]) { folderSites[to] = [...new Set([...(folderSites[to] || []), ...folderSites[from]])]; delete folderSites[from]; await chrome.storage.local.set({ folderSites }); }
  await saveSnippets();
  await saveOrder([...new Set(Atajo.folderList(snippets, folderOrder.map(n => (n === from ? to : n))))]);
}
function editFolder(title, name) {
  const input = el('input', '');
  input.value = name;
  input.setAttribute('aria-label', 'Nombre de la carpeta');
  let done = false;
  const finish = save => { if (done) return; done = true; if (save) renameFolder(name, input.value.trim()); else drawList(); };
  input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
  input.onblur = () => finish(true);
  title.draggable = false; // para poder seleccionar texto dentro del campo
  title.replaceChildren(input);
  input.select();
}
// Carpetas plegadas: se recuerdan en este navegador.
let folded = new Set();
try { folded = new Set(JSON.parse(localStorage.getItem('folded') || '[]')); } catch {}
function fold(name) {
  if (!folded.delete(name)) folded.add(name);
  try { localStorage.setItem('folded', JSON.stringify([...folded])); } catch {}
  drawList();
  [...document.querySelectorAll('#list .fold')].find(b => b.closest('.folder').dataset.name === name)?.focus();
}
// Íconos fijos de la lista (trazos, sin emojis).
const ICON = {
  chevron: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  globe: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  pencil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
};
let foldTimer;
const iconButton = (svg, label) => { const b = el('button', ''); b.type = 'button'; b.innerHTML = svg; b.setAttribute('aria-label', label); b.title = label; return b; };
function folderHeader(name, group, folders, count, open) {
  const title = el('h2', '');
  title.draggable = true;
  title.tabIndex = 0;
  title.title = 'Arrastrá para ordenar (o Alt + ↑ ↓)';
  const arrow = iconButton(ICON.chevron, `${open ? 'Plegar' : 'Desplegar'} ${name || 'Sin carpeta'}`);
  arrow.className = 'fold';
  arrow.setAttribute('aria-expanded', open);
  arrow.onclick = () => fold(name);
  const label = el('span', name || 'Sin carpeta');
  // Un clic pliega; esperamos un instante por si es un doble clic (que renombra).
  label.onclick = e => { if (e.detail === 1) foldTimer = setTimeout(() => fold(name), 250); };
  title.append(arrow, label);
  // A la derecha: el sitio de la carpeta, o cuántos snippets tiene.
  const sites = folderSites[name] || [];
  title.append(el('small', sites.length ? sites.join(', ') : String(count)));
  if (name) {
    const edit = iconButton(ICON.pencil, 'Renombrar ' + name);
    edit.className = 'hover';
    edit.onclick = () => editFolder(title, name);
    title.ondblclick = () => { clearTimeout(foldTimer); editFolder(title, name); };
    // Carpeta por sitio: en esos sitios, sus snippets aparecen primero en el buscador y las sugerencias.
    const globe = iconButton(ICON.globe, `Sitios de ${name}`);
    globe.className = 'hover';
    globe.title = sites.length ? `Va primero en: ${sites.join(', ')}` : 'Elegir sitios donde esta carpeta va primero';
    globe.onclick = async () => {
      const answer = prompt(`Sitios donde "${name}" va primero, separados por coma (ej.: crm.empresa.com, mastercom.com). Vacío para ninguno.`, sites.join(', '));
      if (answer === null) return;
      const list = [...new Set(answer.split(/[,\s]+/).map(s => s.trim().replace(/^\w+:\/\//, '').split('/')[0].toLowerCase()).filter(Boolean))];
      if (list.length) folderSites[name] = list; else delete folderSites[name];
      await chrome.storage.local.set({ folderSites });
      drawList();
    };
    title.append(globe, edit);
  }
  title.onkeydown = async e => {
    const to = folders[folders.indexOf(name) + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0)];
    if (!e.altKey || to === undefined || to === name) return;
    e.preventDefault();
    await saveOrder(Atajo.moveFolder(folders, name, to, e.key === 'ArrowDown'));
    [...document.querySelectorAll('#list h2')].find(h => h.parentNode.dataset.name === name)?.focus();
  };
  title.ondragstart = e => { dragged = name; e.dataTransfer.setData('text/plain', name); e.dataTransfer.effectAllowed = 'move'; };
  title.ondragend = () => { dragged = null; drawList(); };
  const below = e => e.clientY > group.getBoundingClientRect().top + group.offsetHeight / 2;
  group.ondragover = e => {
    if (draggedId === null && dragged === null) return;
    e.preventDefault();
    if (draggedId !== null) return group.classList.add('drop-into');
    group.classList.toggle('drop-after', below(e));
    group.classList.toggle('drop-before', !below(e));
  };
  group.ondragleave = e => { if (!group.contains(e.relatedTarget)) group.classList.remove('drop-before', 'drop-after', 'drop-into'); };
  group.ondrop = e => {
    if (draggedId === null && dragged === null) return;
    e.preventDefault();
    const id = draggedId, from = dragged;
    draggedId = dragged = null;
    $('list').classList.remove('moving');
    if (id !== null) moveSnippet(id, name);
    else saveOrder(Atajo.moveFolder(folders, from, name, below(e)));
  };
  return title;
}

function drawList() {
  const t = $('search').value.toLowerCase();
  const shown = snippets.filter(s => `${s.name} ${s.shortcut} ${s.folder} ${s.body}`.toLowerCase().includes(t))
    .sort((a, b) => a.name.localeCompare(b.name));
  const folders = Atajo.folderList(snippets, folderOrder);
  const groups = [];
  // "Sin carpeta" vacía queda oculta y aparece solo mientras arrastrás un snippet, para poder sacarlo.
  for (const name of folders.includes('') ? folders : [...folders, '']) {
    const inside = shown.filter(s => (s.folder || '') === name);
    if (!inside.length && folders.includes(name)) continue;
    const group = el('div', '');
    group.className = 'folder';
    group.dataset.name = name;
    if (!folders.includes(name)) group.classList.add('spare');
    // Buscando, las carpetas con resultados se abren solas.
    const open = !folded.has(name) || !!t;
    group.append(folderHeader(name, group, folders, inside.length, open));
    for (const s of open ? inside : []) {
      const b = el('button', '');
      b.type = 'button';
      b.setAttribute('aria-current', s.id === current);
      b.append(el('span', s.name), el('code', s.shortcut));
      b.onclick = () => select(s.id);
      b.draggable = true;
      b.ondragstart = e => { draggedId = s.id; e.dataTransfer.setData('text/plain', s.name); e.dataTransfer.effectAllowed = 'move'; $('list').classList.add('moving'); };
      b.ondragend = () => { draggedId = null; $('list').classList.remove('moving'); drawList(); };
      group.append(b);
    }
    groups.push(group);
  }
  $('list').replaceChildren(...groups);
}
function select(id) {
  if (dirty && !confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
  current = id;
  const s = snippets.find(s => s.id === id) || { name: '', shortcut: '', folder: '', body: '', rich: false };
  for (const k of ['name', 'shortcut', 'folder', 'body', 'to', 'cc', 'subject']) F[k].value = s[k] || '';
  $('mail').open = Atajo.isEmail(s);
  rich = s.rich;
  // Formato viejo (**negrita**, _cursiva_): se pasa a HTML para editarlo con la barra. Se guarda así al tocar Guardar.
  if (rich === true) {
    F.body.value = Atajo.tokenize(s.body).map(t => (t.cmd ? t.src : Atajo.toHtml(t.text).replace(/[{}]/g, '\\$&'))).join('');
    rich = 'html';
  }
  for (const k of Object.keys(testValues)) delete testValues[k]; // cada snippet arranca con sus valores por defecto
  dirty = false;
  setMode(mode);
  drawList();
  preview();
}

// El textarea es transparente; los colores se dibujan en un <pre> detrás.
function paint() {
  $('hl').innerHTML = highlight(F.body.value) + '\n ';
  $('hl').scrollTop = F.body.scrollTop;
}
F.body.onscroll = () => ($('hl').scrollTop = F.body.scrollTop);

let version = 0, testValues = {};
document.head.append(Object.assign(document.createElement('style'), { textContent: formView.CSS }));
const view = formView($('preview'), testValues, () => preview());
// rich: false (texto), 'html' (con formato) o true (formato viejo, solo en snippets sin abrir).
let rich = false;
const blocks = blockEditor({ palette: $('palette'), canvas: $('canvas'), snippets: () => snippets, onChange: (code, html) => { F.body.value = code; rich = html ? 'html' : false; dirty = true; preview(); } });
const askAi = prompt => chrome.runtime.sendMessage({ type: 'ai', prompt: `Escribí el texto de un snippet: un mensaje que se inserta con un atajo de teclado. Respondé solo con el texto, sin comillas ni explicaciones, en el idioma del pedido. Pedido: ${prompt}` })
  .then(r => { if (r?.error) throw Error(r.error); return r.data; });
const tools = toolbar({ box: $('toolbar'), blocks, canvas: $('canvas'), findbar: $('findbar'), ai: askAi, onCode: () => { mode = mode === 'code' ? 'blocks' : 'code'; try { localStorage.setItem('mode', mode); } catch {} setMode(mode); } });
$('cmdsearch').oninput = () => blocks.filter($('cmdsearch').value);
// El modo elegido se recuerda; el visual es el predeterminado.
let mode = 'blocks';
try { mode = localStorage.getItem('mode') || mode; } catch {}
function setMode(shown) {
  if (shown === 'blocks') blocks.load(F.body.value, rich === 'html');
  $('blocks').hidden = shown !== 'blocks';
  $('codebox').hidden = shown !== 'code';
  tools.codeMode(shown === 'code');
  if (shown === 'code') paint();
}
// Editar o Vista previa (con el campo de prueba).
function setView(v) {
  $('editpane').hidden = v !== 'edit';
  $('previewpane').hidden = v !== 'preview';
  $('v-edit').setAttribute('aria-pressed', v === 'edit');
  $('v-preview').setAttribute('aria-pressed', v === 'preview');
}
$('v-edit').onclick = () => setView('edit');
$('v-preview').onclick = () => setView('preview');
setView('edit');
// Atajo sugerido a partir del nombre, para no tener que pensarlo.
F.name.onchange = () => {
  if (F.shortcut.value) return;
  const slug = F.name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/)?.[0];
  if (!slug) return;
  let next = '/' + slug.slice(0, 8), n = 2;
  while (snippets.some(s => s.shortcut === next)) next = '/' + slug.slice(0, 8) + n++;
  F.shortcut.value = next;
};
const notice = t => { $('warnings').textContent = t; };
async function preview() {
  const mine = ++version;
  paint();
  try {
    const out = await Atajo.render(F.body.value, { values: testValues, snippets, clipboard: '[portapapeles]', tables: Atajo.parseTables(tables), html: rich === 'html',
      fetch: async () => { throw Error('La vista previa no hace peticiones web'); }, final: false, inline: true });
    if (mine !== version) return;
    view(out, { chips: true, rich: rich ? t => formView.sanitize(Atajo.asHtml(t, rich)) : null });
    notice(out.warnings.filter(w => !out.parts.some(p => p.type === 'error' && p.v === w)).map(w => '⚠ ' + w).join('\n'));
  } catch (e) { if (mine === version) { view({ parts: [], fields: [] }); notice('⚠ ' + e.message); } }
}

form.oninput = () => { dirty = true; preview(); };
form.onsubmit = async e => {
  e.preventDefault();
  const s = { id: current || crypto.randomUUID(), name: F.name.value.trim(), shortcut: F.shortcut.value.trim(), folder: F.folder.value.trim(), body: F.body.value, rich, ...mailFields() };
  if (s.shortcut && snippets.some(x => x.id !== s.id && x.shortcut === s.shortcut)) return flash('Ese atajo ya existe');
  try { for (const k of ['body', 'to', 'cc', 'subject']) Atajo.parse(s[k]); } catch (err) { return flash(err.message); }
  snippets = [...snippets.filter(x => x.id !== s.id), s];
  await saveSnippets();
  current = s.id;
  dirty = false;
  drawList();
  flash('Guardado');
};
$('importbtn').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('import').click(); } };
$('new').onclick = () => { showTab('snippets'); select(null); };
$('delete').onclick = async () => {
  if (!current || !confirm('¿Eliminar este snippet?')) return;
  snippets = snippets.filter(s => s.id !== current);
  await saveSnippets();
  dirty = false;
  select(null);
};
$('search').oninput = drawList;
$('suggest').onchange = () => chrome.storage.local.set({ suggest: $('suggest').checked });
$('run').onclick = () => {
  const body = F.body.value;
  try { Atajo.parse(body); } catch (err) { return flash(err.message); }
  setView('preview');
  atajoTry({ id: current || 'prueba', name: F.name.value || 'Prueba', shortcut: '', body, rich }, $('try'));
};
// Compartir: copia el snippet (y las tablas que usa) en el mismo formato que Importar.
$('share').onclick = async () => {
  const s = { name: F.name.value.trim() || 'Sin nombre', shortcut: F.shortcut.value.trim(), folder: F.folder.value.trim(), body: F.body.value, rich, ...mailFields() };
  const used = Object.fromEntries(Object.entries(tables).filter(([n]) => [s.body, s.to, s.cc, s.subject].some(t => t.includes(n))));
  const json = JSON.stringify({ snippets: [s], tables: used }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = `arbsnip-${s.name.normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'snippet'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  await navigator.clipboard.writeText(json).catch(() => {});
  flash('Copiado y descargado. Quien lo reciba lo carga en Ajustes › Importar.');
};
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

function insert(code) {
  if ($('codebox').hidden) F.body.value += code;
  else { F.body.setRangeText(code, F.body.selectionStart, F.body.selectionEnd, 'end'); F.body.focus(); }
  if (!$('blocks').hidden) blocks.load(F.body.value, rich === 'html');
  dirty = true;
  preview();
}
function showTab(id) {
  for (const t of document.querySelectorAll('.tab')) t.hidden = t.id !== id;
  for (const b of $('tabs').children) b.toggleAttribute('aria-current', b.dataset.tab === id);
  scrollTo(0, 0);
}
$('tabs').onclick = e => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); };

let group, grid;
for (const h of HELP) {
  const chip = el('button', h.label);
  chip.type = 'button';
  chip.title = `${h.desc}\n${h.code}`;
  chip.onclick = () => insert(h.code);
  $('cmds').append(chip);
  if (h.group !== group) {
    grid = el('div', '');
    grid.className = 'cards';
    $('help').append(el('h2', (group = h.group)), grid);
  }
  const card = el('article', ''), use = el('button', 'Usar en el editor');
  card.className = 'card';
  use.onclick = () => { showTab('snippets'); insert(h.code); };
  const code = el('pre', '');
  code.innerHTML = highlight(h.code);
  // el mismo comando en los dos modos: el bloque de la paleta y su código
  const visual = el('p', '🧩 Visual: ');
  visual.className = 'visual';
  const found = blockEditor.PALETTE.flatMap(([, type, list]) => list.map(([label]) => ({ type, label }))).find(b => b.label.slice(b.label.indexOf(' ') + 1) === h.block);
  const tag = el('span', found ? found.label : 'solo en modo Código');
  if (found) tag.className = `tag b-${found.type}`;
  visual.append(tag);
  card.append(el('h3', h.block || h.label), el('p', h.desc), visual, el('small', '</> Código'), code, use);
  grid.append(card);
}

const DECISION_EXAMPLE = {
  envios: 'pais,monto,=costo,=plazo\nAR,>=50000,0,3 días\nAR,<50000,4500,3 días\nUY|CL,*,9000,7 días\n*,*,15000,15 días',
  promos: 'pais,monto,=promo\n*,>=50000,Envío gratis\n*,>=100000,10% de descuento\nAR,*,3 cuotas sin interés',
};
$('example').onclick = async () => {
  for (const [n, csv] of Object.entries(DECISION_EXAMPLE)) if (!(n in tables)) tables[n] = csv;
  if (!snippets.some(s => s.shortcut === '/envio')) snippets.push({ id: crypto.randomUUID(), name: 'Envío (tabla de decisión)', shortcut: '/envio', folder: 'Ejemplos',
    body: 'País: {formmenu: name=pais; AR; UY; CL; otro}\nMonto: {formtext: name=monto; default=60000}\n{run: r = decide("envios")}El envío cuesta ${=r.costo} y tarda {=r.plazo}.\n{repeat: for p in decide_all("promos")}• {=p.promo}\n{endrepeat}' });
  await chrome.storage.local.set({ tables, snippets });
  drawTables();
  drawList();
  showTab('snippets');
  select(snippets.find(s => s.shortcut === '/envio').id);
};

$('emails').onclick = async () => {
  // Un atajo se expande apenas coincide: con /seg cargado nunca se llega a escribir /segui.
  const clash = e => snippets.some(s => s.shortcut && (s.shortcut.startsWith(e.shortcut) || e.shortcut.startsWith(s.shortcut)));
  const added = EMAILS.filter(e => !clash(e)).map(e => ({ ...e, id: crypto.randomUUID() }));
  snippets.push(...added);
  await saveSnippets();
  drawList();
  showTab('snippets');
  if (added.length) select(added[0].id);
  const skipped = EMAILS.length - added.length;
  flash(`Plantillas agregadas: ${added.length}` + (skipped ? `; ${skipped} no, porque su atajo choca con uno tuyo` : ''));
};

const effects = () => ({ confetti: $('confetti').checked, anim: $('anim').checked, sound: $('sound').checked });
$('confetti').onchange = $('anim').onchange = $('sound').onchange = () => chrome.storage.local.set({ fx: effects() });
$('tryfx').onclick = () => celebrate({ ...effects(), force: true, text: 'Así se ve' });

$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ snippets, tables, folderOrder }, null, 2)], { type: 'application/json' }));
  a.download = 'arbsnip-backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
};
$('import').onchange = async e => {
  try {
    const file = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(file.snippets)) throw Error('El archivo no tiene snippets');
    const incoming = file.snippets.filter(s => typeof s?.body === 'string').map(s => ({ id: crypto.randomUUID(), name: String(s.name || 'Sin nombre'), shortcut: String(s.shortcut || ''), folder: String(s.folder || ''), body: s.body, rich: s.rich === 'html' ? 'html' : !!s.rich, to: String(s.to || ''), cc: String(s.cc || ''), subject: String(s.subject || '') }));
    const code = s => [s.body, s.to, s.cc, s.subject].join('\n');
    const net = [...new Set(incoming.flatMap(s => Atajo.networkUses(code(s))))];
    if (incoming.some(s => /\{(click|key)\b/.test(code(s)))) net.push('(además hacen clics o pulsan teclas en la página)');
    if (net.length && !confirm(`Estos snippets pueden enviar datos a:\n${net.join('\n')}\n\nImportá solo si confiás en quien te los pasó. ¿Continuar?`)) return;
    const taken = new Set(snippets.map(s => s.shortcut));
    let skipped = 0;
    for (const s of incoming) {
      if (s.shortcut && taken.has(s.shortcut)) { s.shortcut = ''; skipped++; }
      taken.add(s.shortcut);
      snippets.push(s);
    }
    for (const [n, csv] of Object.entries(file.tables || {})) if (!(n in tables) && typeof csv === 'string') tables[n] = csv;
    if (!folderOrder.length && Array.isArray(file.folderOrder)) folderOrder = file.folderOrder.map(String);
    await chrome.storage.local.set({ snippets, tables, folderOrder });
    drawList(); drawTables();
    flash(`Importados ${incoming.length}` + (skipped ? `; ${skipped} sin atajo por estar repetido` : ''));
  } catch (err) { alert('No se pudo importar: ' + err.message); }
  e.target.value = '';
};

function drawTables(sel = '') {
  $('tsel').replaceChildren(new Option('(nueva tabla)', ''), ...Object.keys(tables).map(n => new Option(n, n)));
  $('tsel').value = sel;
  $('tname').value = sel;
  $('tcsv').value = tables[sel] || '';
  fromCsv();
}

// Grilla editable sobre el CSV, que sigue siendo lo que se guarda. cells[0] son los nombres de columna.
let cells = [], testVals = {};
const pad = () => { const w = Math.max(1, ...cells.map(r => r.length)); cells = cells.map(r => [...r, ...Array(w - r.length).fill('')]); };
function fromCsv() {
  cells = Atajo.csvRows($('tcsv').value);
  if (!cells.length) cells = [['', ''], ['', '']];
  pad(); drawGrid();
}
function changed() { $('tcsv').value = Atajo.toCsv(cells); testRules(); }
function drawGrid() {
  const cell = (r, c) => {
    const td = document.createElement(r ? 'td' : 'th'), input = document.createElement('input');
    input.value = cells[r][c];
    input.setAttribute('aria-label', r ? `Fila ${r}, ${cells[0][c] || 'columna ' + (c + 1)}` : `Nombre de la columna ${c + 1}`);
    if (!r) td.classList.toggle('result', cells[0][c].startsWith('='));
    input.oninput = () => {
      cells[r][c] = input.value;
      if (!r) { td.classList.toggle('result', input.value.startsWith('=')); drawTester(); }
      changed();
    };
    td.append(input);
    return td;
  };
  const remove = (label, fn) => { const b = document.createElement('button'); b.textContent = '×'; b.title = b.ariaLabel = label; b.onclick = () => { fn(); drawGrid(); changed(); }; return b; };
  const head = document.createElement('tr');
  head.append(...cells[0].map((_, c) => cell(0, c)), document.createElement('th'));
  const foot = document.createElement('tr');
  foot.append(...cells[0].map((name, c) => { const td = document.createElement('td'); if (cells[0].length > 1) td.append(remove(`Borrar columna ${name || c + 1}`, () => cells.forEach(r => r.splice(c, 1)))); return td; }));
  $('tgrid').replaceChildren(head, ...cells.slice(1).map((row, i) => {
    const tr = document.createElement('tr'), td = document.createElement('td');
    tr.append(...row.map((_, c) => cell(i + 1, c)));
    td.append(remove(`Borrar fila ${i + 1}`, () => cells.splice(i + 1, 1)));
    tr.append(td);
    return tr;
  }), foot);
  drawTester();
}
$('addrow').onclick = () => { cells.push(cells[0].map(() => '')); drawGrid(); changed(); $('tgrid').rows[cells.length - 1].querySelector('input').focus(); };
$('addcol').onclick = () => { cells.forEach(r => r.push('')); drawGrid(); changed(); $('tgrid').rows[0].cells[cells[0].length - 1].querySelector('input').focus(); };
$('tcsv').oninput = fromCsv;

// Probador: un campo por cada condición; marca las filas que cumplen, como decide_all, y la primera, como decide.
function drawTester() {
  const conditions = cells[0].map(h => h.trim()).filter(h => h && !h.startsWith('='));
  $('ttest').hidden = !cells[0].some(h => h.trim().startsWith('='));
  $('tvals').replaceChildren(...conditions.map(name => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.textContent = name;
    input.value = testVals[name] ?? '';
    input.placeholder = 'valor de prueba';
    input.oninput = () => { testVals[name] = input.value; testRules(); };
    label.append(input);
    return label;
  }));
  testRules();
}
function testRules() {
  if ($('ttest').hidden) return;
  const cols = cells[0].map(h => h.trim());
  const hits = cells.slice(1).map((row, i) => cols.every((h, c) => !h || h.startsWith('=') || Atajo.matches(row[c].trim(), testVals[h] ?? '')) ? i + 1 : 0).filter(Boolean);
  [...$('tgrid').rows].forEach((tr, i) => { tr.classList.toggle('hit', hits.includes(i)); tr.classList.toggle('first', i === hits[0]); });
  const result = r => cols.map((h, c) => (h.startsWith('=') ? `${h.slice(1).trim()}: ${cells[r][c]}` : '')).filter(Boolean).join(', ');
  $('tout').textContent = hits.length ? `Cumplen las filas ${hits.join(', ')}. decide() devuelve la fila ${hits[0]} → ${result(hits[0])}` : 'Ninguna fila cumple.';
}
$('tsel').onchange = () => drawTables($('tsel').value);
$('tsave').onclick = async () => {
  const n = $('tname').value.trim();
  if (!n) return;
  tables[n] = $('tcsv').value;
  await chrome.storage.local.set({ tables });
  drawTables(n); preview();
};
$('tdel').onclick = async () => {
  const n = $('tsel').value;
  if (!n || !confirm(`¿Eliminar la tabla ${n}?`)) return;
  delete tables[n];
  await chrome.storage.local.set({ tables });
  drawTables();
};
$('aisave').onclick = async () => { await chrome.storage.local.set({ ai: { key: $('key').value.trim(), model: $('model').value.trim() } }); alert('Guardado'); };

// Texto guardado desde una web: las llaves se escapan para que nunca se ejecute como comando.
async function openDraft() {
  const { draft } = await chrome.storage.session.get('draft');
  history.replaceState(null, '', location.pathname);
  if (!draft) return;
  await chrome.storage.session.remove('draft');
  select(null);
  F.name.value = draft.trim().split('\n')[0].slice(0, 40);
  F.body.value = draft.replace(/[{}]/g, '\\$&');
  dirty = true;
  setMode(mode);
  preview();
  F.shortcut.focus();
  flash('Poné un atajo y guardá');
}

chrome.storage.local.get(['snippets', 'tables', 'stats', 'ai', 'fx', 'suggest', 'folderOrder', 'blocked', 'theme', 'autoBackup', 'folderSites', 'keepHistory', 'counters']).then(async d => {
  snippets = d.snippets || EXAMPLES.map(s => ({ ...s, id: crypto.randomUUID() }));
  if (!d.snippets) await saveSnippets();
  tables = d.tables || {};
  folderOrder = d.folderOrder || [];
  folderSites = d.folderSites || {};
  $('keephistory').checked = d.keepHistory !== false;
  drawCounters(d.counters || {});
  $('confetti').checked = d.fx?.confetti ?? true;
  $('anim').checked = d.fx?.anim ?? true;
  $('sound').checked = d.fx?.sound ?? true;
  $('suggest').checked = d.suggest !== false;
  $('blocked').value = (d.blocked || []).join('\n');
  $('theme').value = d.theme || 'auto';
  showTheme(d.theme);
  $('autobackup').checked = !!d.autoBackup && await chrome.permissions.contains({ permissions: ['downloads'] });
  $('key').value = d.ai?.key || '';
  $('model').value = d.ai?.model || '';
  const all = Object.values(d.stats || {});
  const uses = all.reduce((n, s) => n + s.uses, 0), saved = all.reduce((n, s) => n + s.saved, 0);
  // En cero no dice nada: no se muestra.
  $('stats').textContent = uses ? `${uses} usos · ${saved} caracteres ahorrados (~${Math.round(saved / 200)} min)` : '';
  drawTables();
  select(snippets[0]?.id || null);
  if (location.hash === '#draft') await openDraft();
});

// Firefox no da el permiso de las páginas al instalar: hay que pedirlo (y solo con un clic).
const ALL = { origins: ['<all_urls>'] };
const checkPerm = () => chrome.permissions.contains(ALL).then(ok => { $('perm').hidden = ok; });
$('permbtn').onclick = () => chrome.permissions.request(ALL).then(checkPerm);
checkPerm();

$('blocked').onchange = () => {
  const blocked = [...new Set($('blocked').value.split('\n').map(l => l.trim().replace(/^\w+:\/\//, '').split('/')[0].toLowerCase()).filter(Boolean))];
  $('blocked').value = blocked.join('\n');
  chrome.storage.local.set({ blocked });
};
function showTheme(theme) {
  for (const sheet of document.styleSheets) Atajo.applyTheme(sheet, theme);
  document.documentElement.style.colorScheme = theme === 'light' || theme === 'dark' ? theme : '';
}
$('theme').onchange = () => { chrome.storage.local.set({ theme: $('theme').value }); showTheme($('theme').value); };
// La descarga es un permiso opcional: se pide recién al activar la copia.
$('autobackup').onchange = async () => {
  const on = $('autobackup').checked && await chrome.permissions.request({ permissions: ['downloads'] });
  $('autobackup').checked = on;
  await chrome.storage.local.set({ autoBackup: on });
  if (on && await chrome.runtime.sendMessage({ type: 'backup' }).then(r => r?.data)) flash('Copia guardada en Descargas › Arbsnip');
};

// Columnas de ancho ajustable: se arrastra el separador (o flechas con el foco en él). Doble clic vuelve al ancho original.
const WIDTH = { left: [268, 180, 440], right: [288, 220, 480] };
const widths = { left: WIDTH.left[0], right: WIDTH.right[0] };
try { Object.assign(widths, JSON.parse(localStorage.getItem('widths') || '{}')); } catch {}
function setWidth(side, px, save = true) {
  const [, min, max] = WIDTH[side];
  widths[side] = Math.round(Math.min(max, Math.max(min, px)));
  $('snippets').style.setProperty('--' + side, widths[side] + 'px');
  document.querySelector(`.split[data-side=${side}]`).setAttribute('aria-valuenow', widths[side]);
  if (save) try { localStorage.setItem('widths', JSON.stringify(widths)); } catch {}
}
for (const bar of document.querySelectorAll('.split')) {
  const side = bar.dataset.side;
  bar.setAttribute('aria-valuemin', WIDTH[side][1]);
  bar.setAttribute('aria-valuemax', WIDTH[side][2]);
  setWidth(side, widths[side], false);
  bar.onpointerdown = e => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const x = e.clientX, start = widths[side];
    bar.onpointermove = m => setWidth(side, start + (side === 'left' ? m.clientX - x : x - m.clientX));
    bar.onpointerup = () => (bar.onpointermove = null);
  };
  bar.ondblclick = () => setWidth(side, WIDTH[side][0]);
  bar.onkeydown = e => {
    const step = { ArrowLeft: -16, ArrowRight: 16 }[e.key];
    if (!step) return;
    e.preventDefault();
    setWidth(side, widths[side] + (side === 'left' ? step : -step));
  };
}

// Historial de inserciones (se ve en el buscador de la barra) y contadores.
$('keephistory').onchange = () => chrome.storage.local.set({ keepHistory: $('keephistory').checked });
$('clearhistory').onclick = async () => { await chrome.storage.local.remove('history'); flash('Historial borrado'); };
function drawCounters(counters) {
  const names = Object.keys(counters).sort();
  $('counters').replaceChildren(...(names.length ? names.map(name => {
    const li = document.createElement('li'), reset = document.createElement('button');
    li.append(Object.assign(document.createElement('span'), { textContent: `${name}: va por ${counters[name]}` }));
    reset.type = 'button';
    reset.textContent = 'Reiniciar';
    reset.onclick = async () => {
      if (!confirm(`¿Reiniciar el contador "${name}"? El próximo vuelve a empezar desde el inicio.`)) return;
      const { counters: now = {} } = await chrome.storage.local.get('counters');
      delete now[name];
      await chrome.storage.local.set({ counters: now });
      drawCounters(now);
    };
    li.append(reset);
    return li;
  }) : [Object.assign(document.createElement('li'), { textContent: 'Todavía no usaste ningún contador.' })]));
}

// Menú ⋯ (Compartir, Eliminar): se abre junto a su botón y se cierra al elegir.
$('moremenu').addEventListener('toggle', e => {
  if (e.newState !== 'open') return;
  const r = $('moreacts').getBoundingClientRect(), m = $('moremenu');
  m.style.top = r.bottom + 6 + 'px';
  m.style.left = Math.max(8, r.right - m.offsetWidth) + 'px';
});
$('moremenu').addEventListener('click', e => { if (e.target.closest('button')) $('moremenu').hidePopover(); });
