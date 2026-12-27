const q = document.getElementById('q'), list = document.getElementById('list'), notice = document.getElementById('notice');
document.getElementById('edit').onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.local.get(['snippets', 'folderOrder', 'tables']).then(({ snippets = [], folderOrder, tables = {} }) => {
  const folders = Atajo.folderList(snippets, folderOrder);
  snippets.sort((a, b) => folders.indexOf(a.folder || '') - folders.indexOf(b.folder || '') || a.name.localeCompare(b.name));
  async function insert(s) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const frameId = (await chrome.storage.session.get('frame' + tab.id))['frame' + tab.id] || 0;
    if (await chrome.tabs.sendMessage(tab.id, { type: 'insert', id: s.id }, { frameId }).catch(() => false)) return window.close();
    // Sin campo donde insertar (o una página donde el navegador bloquea extensiones): se copia.
    try {
      const call = msg => chrome.runtime.sendMessage(msg).then(r => { if (r.error) throw Error(r.error); return r.data; });
      const out = await Atajo.render(s.body, { values: {}, snippets, tables: Atajo.parseTables(tables), clipboard: '', final: true, html: s.rich === 'html',
        site: () => '', fetch: req => call({ type: 'fetch', req }), ai: prompt => call({ type: 'ai', prompt }) });
      if (out.warnings.length) throw Error(out.warnings.join('\n'));
      const text = out.parts.filter(p => p.type === 'text').map(p => p.v).join('');
      await navigator.clipboard.writeText(Atajo.asPlain(text, s.rich));
      notice.textContent = '📋 Copiado. Pegalo con Ctrl+V (los campos del formulario quedaron con su valor inicial).';
    } catch (e) {
      notice.textContent = '⚠ ' + e.message;
    }
  }
  let shown = [];
  function draw() {
    const t = q.value.toLowerCase();
    shown = snippets.filter(s => `${s.name} ${s.shortcut} ${s.folder} ${s.body}`.toLowerCase().includes(t));
    list.replaceChildren(...shown.map(s => {
      const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), c = document.createElement('code');
      n.textContent = s.name; c.textContent = s.shortcut; b.append(n, c); b.onclick = () => insert(s); li.append(b);
      return li;
    }));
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
  const draw = () => { button.textContent = blocked.includes(site) ? `▶ Reactivar en ${site}` : `⏸ Pausar en ${site}`; };
  button.hidden = false;
  draw();
  button.onclick = async () => {
    blocked = blocked.includes(site) ? blocked.filter(h => h !== site) : [...blocked, site];
    await chrome.storage.local.set({ blocked });
    draw();
  };
});
