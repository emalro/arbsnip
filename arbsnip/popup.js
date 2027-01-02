document.head.append(Object.assign(document.createElement('style'), { textContent: formView.CSS }));
const q = document.getElementById('q'), list = document.getElementById('list'), notice = document.getElementById('notice');
document.getElementById('edit').onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.local.get(['snippets', 'folderOrder', 'tables', 'folderSites', 'history', 'counters']).then(async ({ snippets = [], folderOrder, tables = {}, folderSites = {}, history = [], counters = {} }) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = '';
  try { host = new URL(tab.url).hostname; } catch {}
  // Primero las carpetas de este sitio, después el resto en su orden.
  const here = new Set(Object.entries(folderSites).filter(([, sites]) => Atajo.siteMatches(host, sites)).map(([f]) => f));
  const folders = Atajo.folderList(snippets, folderOrder);
  const rank = s => (here.has(s.folder || '') ? -1 : folders.indexOf(s.folder || ''));
  snippets.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const call = msg => chrome.runtime.sendMessage(msg).then(r => { if (r.error) throw Error(r.error); return r.data; });
  // Abre un email nuevo con Para, CC, Asunto y cuerpo: en esta pestaña si es Gmail, si no en otra. No envía nada.
  const mail = document.getElementById('mail'), mailForm = mail.querySelector('form'), mailError = document.getElementById('mailerror');
  async function email(s, start = {}) {
    notice.textContent = mailError.textContent = '';
    if (host === 'mail.google.com' && await chrome.tabs.sendMessage(tab.id, { type: 'insert', id: s.id, values: start, compose: true }, { frameId: 0 }).catch(() => false)) return window.close();
    const values = { ...start }, cache = new Map();
    try {
      const used = [s.body, s.to, s.cc, s.subject, ...snippets.map(x => x.body)].some(t => t?.includes('{clipboard'));
      const env = { values, counters, snippets, tables: Atajo.parseTables(tables), clipboard: used ? await navigator.clipboard.readText().catch(() => '') : '',
        site: what => ({ url: tab.url, domain: host, title: tab.title })[what] || '',
        fetch: req => { if (!cache.has(req.url)) cache.set(req.url, call({ type: 'fetch', req })); return cache.get(req.url); }, ai: prompt => call({ type: 'ai', prompt }) };
      const open = async () => {
        const out = await Atajo.renderEmail(s, { ...env, final: true });
        if (out.warnings.length) throw Error(out.warnings.join('\n'));
        const url = Atajo.gmailUrl(s, out.parts);
        if (Object.keys(out.counters).length) await chrome.storage.local.set({ counters: { ...(await chrome.storage.local.get('counters')).counters, ...out.counters } });
        await chrome.tabs.create({ url });
        window.close();
      };
      if (!(await Atajo.renderEmail(s, env)).fields.length) return await open();
      const ok = mailForm.querySelector('.primary');
      let version = 0;
      const views = [...mail.querySelectorAll('[data-k]')].map(box => { box.replaceChildren(); return [box.dataset.k, formView(box, values, update)]; });
      async function update() {
        const mine = ++version;
        try {
          const out = await Atajo.renderEmail(s, { ...env, inline: true });
          if (mine !== version) return;
          for (const [k, view] of views) view({ fields: out.fields, parts: out.parts[k] }, { rich: k === 'body' && s.rich ? t => formView.sanitize(Atajo.asHtml(t, s.rich)) : null });
          mailError.textContent = out.warnings.map(w => '⚠ ' + w).join('\n');
          ok.disabled = out.warnings.length > 0;
        } catch (e) { if (mine === version) { mailError.textContent = '⚠ ' + e.message; ok.disabled = true; } }
      }
      mailForm.onsubmit = async e => {
        e.preventDefault();
        ok.disabled = true; // sin doble clic: la IA puede tardar
        try { await open(); } catch (err) { mailError.textContent = '⚠ ' + err.message; ok.disabled = false; }
      };
      mail.querySelector('h2').textContent = s.name;
      document.getElementById('search').hidden = true;
      mail.hidden = false;
      await update();
      mail.querySelector('input,select,textarea')?.focus();
    } catch (e) { notice.textContent = '⚠ ' + e.message; }
  }
  document.getElementById('back').onclick = () => { mail.hidden = true; document.getElementById('search').hidden = false; q.focus(); };
  async function insert(s, values = {}) {
    const frameId = (await chrome.storage.session.get('frame' + tab.id))['frame' + tab.id] || 0;
    if (await chrome.tabs.sendMessage(tab.id, { type: 'insert', id: s.id, values }, { frameId }).catch(() => false)) return window.close();
    if (Atajo.isEmail(s)) return email(s, values);
    // Sin campo donde insertar (o una página donde el navegador bloquea extensiones): se copia.
    try {
      const out = await Atajo.render(s.body, { values: { ...values }, counters, snippets, tables: Atajo.parseTables(tables), clipboard: '', final: true, html: s.rich === 'html',
        site: () => '', fetch: req => call({ type: 'fetch', req }), ai: prompt => call({ type: 'ai', prompt }) });
      if (out.warnings.length) throw Error(out.warnings.join('\n'));
      const text = out.parts.filter(p => p.type === 'text').map(p => p.v).join('');
      await navigator.clipboard.writeText(Atajo.asPlain(text, s.rich));
      notice.textContent = '📋 Copiado. Pegalo con Ctrl+V (los campos del formulario quedaron con su valor inicial).';
    } catch (e) {
      notice.textContent = '⚠ ' + e.message;
    }
  }
  // Recientes: los últimos distintos (mismo snippet y mismos datos cuentan una vez).
  const byId = new Map(snippets.map(s => [s.id, s]));
  const recent = [...new Map(history.filter(h => byId.has(h.id)).map(h => [h.id + JSON.stringify(h.values), h])).values()].slice(0, 5);
  const heading = text => Object.assign(document.createElement('li'), { className: 'group', textContent: text });
  function row(s, note, onclick, values) {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), c = document.createElement('code');
    n.textContent = s.name;
    if (note) n.append(Object.assign(document.createElement('small'), { textContent: note }));
    c.textContent = s.shortcut;
    b.append(n, c);
    b.onclick = onclick;
    li.append(b);
    if (Atajo.isEmail(s)) {
      const m = Object.assign(document.createElement('button'), { className: 'mail', textContent: '✉ Email', title: 'Abrir un email nuevo en Gmail con todo completo', onclick: () => email(s, values) });
      m.setAttribute('aria-label', `Abrir email en Gmail: ${s.name}`);
      li.className = 'pair';
      li.append(m);
    }
    return li;
  }
  let shown = [];
  function draw() {
    const t = q.value.toLowerCase();
    shown = snippets.filter(s => `${s.name} ${s.shortcut} ${s.folder} ${s.body}`.toLowerCase().includes(t));
    const items = [];
    if (!t && recent.length) {
      items.push(heading('Recientes'));
      for (const h of recent) items.push(row(byId.get(h.id), Object.values(h.values).filter(v => v !== '' && v !== false).join(' · ').slice(0, 60), () => insert(byId.get(h.id), h.values), h.values));
    }
    const local = shown.filter(s => here.has(s.folder || ''));
    if (local.length) items.push(heading('En este sitio'), ...local.map(s => row(s, '', () => insert(s))));
    const rest = shown.filter(s => !here.has(s.folder || ''));
    if (rest.length) items.push(...(local.length || (!t && recent.length) ? [heading('Todos')] : []), ...rest.map(s => row(s, '', () => insert(s))));
    list.replaceChildren(...items);
    if (!shown.length) list.append(Object.assign(document.createElement('li'), { textContent: 'No hay snippets que coincidan.' }));
  }
  q.oninput = draw;
  q.onkeydown = e => { if (e.key === 'Enter' && shown[0]) insert(shown[0]); };
  draw();
});

// Pausar o reactivar Arbsnip en el sitio de la pestaña actual, y el tema elegido.
chrome.storage.local.get(['blocked', 'theme']).then(async ({ blocked = [], theme }) => {
  for (const sheet of document.styleSheets) Atajo.applyTheme(sheet, theme);
  if (theme === 'light' || theme === 'dark') document.documentElement.style.colorScheme = theme;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let site;
  try { site = /^https?:$/.test(new URL(tab.url).protocol) && new URL(tab.url).hostname; } catch {}
  if (!site) return;
  const button = document.getElementById('site');
  const draw = () => { button.textContent = blocked.includes(site) ? `Reactivar en ${site}` : `Pausar en ${site}`; };
  button.hidden = false;
  draw();
  button.onclick = async () => {
    blocked = blocked.includes(site) ? blocked.filter(h => h !== site) : [...blocked, site];
    await chrome.storage.local.set({ blocked });
    draw();
  };
});
