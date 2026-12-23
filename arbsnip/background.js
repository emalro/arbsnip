// Las peticiones salen de acá para evitar CORS; sin cookies, para no actuar con la sesión del usuario.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'focus') { chrome.storage.session.set({ ['frame' + sender.tab?.id]: sender.frameId }); return; }
  const job = msg.type === 'fetch' ? doFetch(msg.req) : msg.type === 'ai' ? doAi(msg.prompt) : msg.type === 'backup' ? backup() : null;
  if (!job) return;
  job.then(data => reply({ data }), e => reply({ error: e.message }));
  return true;
});

async function doFetch({ url, method, body }) {
  if (!/^https?:\/\//.test(url)) throw Error('Solo URLs http(s)');
  const res = await fetch(url, { method, body: method === 'GET' ? undefined : body, credentials: 'omit', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error(`HTTP ${res.status} en ${url}`);
  return res.text();
}

async function doAi(prompt) {
  const { ai = {} } = await chrome.storage.local.get('ai');
  if (!ai.key) throw Error('Cargá tu clave de API en Opciones > Ajustes');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': ai.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: ai.model || 'claude-haiku-5-5', max_tokens: 1024, messages: [{ role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(60000),
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error?.message || 'Error de la API');
  return json.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

chrome.runtime.onInstalled.addListener(({ reason }) => { if (reason === 'install') chrome.runtime.openOptionsPage(); });

chrome.runtime.onInstalled.addListener(() => chrome.contextMenus.removeAll(() =>
  chrome.contextMenus.create({ id: 'save', title: 'Guardar en Arbsnip', contexts: ['selection'] })));

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  // Se pide al content script porque info.selectionText pierde los saltos de línea.
  const text = await chrome.tabs.sendMessage(tab.id, { type: 'selection' }, { frameId: info.frameId }).catch(() => '');
  await chrome.storage.session.set({ draft: text || info.selectionText });
  await chrome.tabs.create({ url: 'options.html#draft' });
});

// Copia automática diaria en Descargas/Arbsnip, si está activada en Ajustes y algo cambió.
// get antes de create: el service worker arranca seguido y create reiniciaría la cuenta.
chrome.alarms.get('backup').then(a => a || chrome.alarms.create('backup', { delayInMinutes: 1, periodInMinutes: 24 * 60 }));
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'backup') backup(); });

async function backup() {
  const d = await chrome.storage.local.get(['autoBackup', 'snippets', 'tables', 'folderOrder', 'lastBackup']);
  if (!d.autoBackup || !d.snippets?.length || !chrome.downloads) return false;
  const json = JSON.stringify({ snippets: d.snippets, tables: d.tables || {}, folderOrder: d.folderOrder || [] }, null, 2);
  if (json === d.lastBackup) return false;
  // Firefox tiene URL.createObjectURL en el fondo; el service worker de Chrome no.
  const url = URL.createObjectURL ? URL.createObjectURL(new Blob([json], { type: 'application/json' })) : 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
  await chrome.downloads.download({ url, filename: `Arbsnip/arbsnip-${new Date().toISOString().slice(0, 10)}.json`, conflictAction: 'overwrite', saveAs: false });
  await chrome.storage.local.set({ lastBackup: json });
  return true;
}
