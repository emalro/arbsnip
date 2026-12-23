const q = document.getElementById('q'), list = document.getElementById('list');
document.getElementById('edit').onclick = () => chrome.runtime.openOptionsPage();
chrome.storage.local.get(['snippets', 'folderOrder']).then(({ snippets = [], folderOrder }) => {
  const folders = Atajo.folderList(snippets, folderOrder);
  snippets.sort((a, b) => folders.indexOf(a.folder || '') - folders.indexOf(b.folder || '') || a.name.localeCompare(b.name));
  async function insert(s) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const frameId = (await chrome.storage.session.get('frame' + tab.id))['frame' + tab.id] || 0;
    await chrome.tabs.sendMessage(tab.id, { type: 'insert', id: s.id }, { frameId }).catch(() => {});
    window.close();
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
