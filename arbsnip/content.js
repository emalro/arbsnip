(() => {
  let data = { snippets: [], tables: {} };
  let lastKey = 0, typed = '', busy = false, last = null, closeForm = null, menu = null, suggest = true, paused = false, theme = 'auto';
  // Se registra al inicio de la página (document_start) para ganarle a las webs que se quedan con Escape.
  addEventListener('keydown', e => {
    if (menu && e.isTrusted && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      // Enter solo elige si ya te moviste con las flechas: en un chat, Enter tiene que seguir enviando.
      const pick = (e.key === 'Tab' && !e.shiftKey) || (e.key === 'Enter' && menu.moved);
      if (step || pick || e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (step) mark(menu.index + step, true); else if (pick) choose(menu.index); else hideMenu();
        return;
      }
    }
    if (!closeForm || !e.isTrusted || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeForm();
  }, true);
  // El sitio de la pestaña, también desde un iframe. shortcut: en Firefox no hay ancestorOrigins y un iframe en blanco no se pausa, mejorarlo si alguien lo nota.
  const tabSite = (() => { try { return new URL(location.ancestorOrigins?.[location.ancestorOrigins.length - 1] || location.href).hostname; } catch { return ''; } })();
  let siteFolders = new Set();
  const load = () => chrome.storage.local.get(['snippets', 'tables', 'suggest', 'blocked', 'theme', 'folderSites']).then(d => {
    suggest = d.suggest !== false;
    siteFolders = new Set(Object.entries(d.folderSites || {}).filter(([, sites]) => Atajo.siteMatches(tabSite, sites)).map(([f]) => f));
    paused = (d.blocked || []).includes(tabSite);
    theme = d.theme || 'auto';
    data = { snippets: d.snippets || [], tables: Atajo.parseTables(d.tables || {}) };
  });
  load();
  chrome.storage.onChanged.addListener(load);

  const isText = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && typeof el.selectionStart === 'number' && el.type !== 'password'));
  // En las páginas de la propia extensión solo funciona en el campo de prueba, no en el editor.
  const ownPage = location.protocol === 'chrome-extension:';
  // Los campos de email no informan el cursor: se usan las teclas recordadas.
  const isEditable = el => (isText(el) || el?.isContentEditable || (el?.tagName === 'INPUT' && el.type === 'email')) && (!ownPage || el.id === 'try');
  const target = e => e.composedPath()[0];
  // Google Docs dibuja con canvas: lo que escribís va a un campo invisible en este iframe, que se vacía solo.
  // Ahí se inserta "pegando", y el formulario y las sugerencias se muestran en la página de afuera.
  const docsInput = !!frameElement?.classList.contains('docs-texteventtarget-iframe');
  const ui = docsInput ? parent.document : document;

  // Solo teclas reales disparan snippets: así una página no puede forzar una expansión (y leer tu portapapeles).
  addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    lastKey = Date.now();
    // Lo último que escribiste, para editores que no dejan leerlo (email, Google Docs). Flechas, Enter, etc. lo vacían.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) typed = (typed + e.key).slice(-60);
    else if (e.key === 'Backspace') typed = typed.slice(0, -1);
    else if (!['Shift', 'CapsLock', 'AltGraph', 'Dead'].includes(e.key)) typed = '';
  }, true);
  addEventListener('mousedown', e => { if (e.isTrusted) typed = ''; }, true);
  addEventListener('focusin', e => { typed = ''; if (isEditable(target(e))) { last = { el: target(e) }; chrome.runtime.sendMessage({ type: 'focus' }); } }, true);
  addEventListener('focusout', e => { if (last?.el === target(e)) last = snapshot(target(e)); }, true);

  function snapshot(el) {
    if (isText(el)) return { el, start: el.selectionStart, end: el.selectionEnd };
    if (!el.isContentEditable) return { el };
    const sel = el.getRootNode().getSelection?.() || getSelection();
    return { el, range: sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null };
  }
  function restore(s) {
    s.el.focus();
    if (s.start !== undefined) s.el.setSelectionRange(s.start, s.end);
    else if (s.range) { const sel = getSelection(); sel.removeAllRanges(); sel.addRange(s.range); }
  }

  addEventListener('input', e => {
    const el = target(e);
    hideMenu();
    if (paused || !e.isTrusted || busy || !isEditable(el) || Date.now() - lastKey > 500) return;
    let before = '', node, offset;
    if (isText(el)) before = el.value.slice(0, el.selectionStart);
    else if (el.isContentEditable) {
      const sel = el.getRootNode().getSelection?.() || getSelection();
      node = sel.anchorNode; offset = sel.anchorOffset;
      if (node?.nodeType === 3) before = node.data.slice(0, offset);
    }
    // Si el campo guarda menos de lo que escribiste, no lo muestra: se usan las teclas.
    const blind = docsInput || before.length < typed.length;
    if (blind) before = typed;
    const spotFor = length => {
      if (isText(el)) return { el, start: el.selectionStart - length, end: el.selectionStart, typed: true };
      if (blind) return { el, back: length, typed: true };
      const range = document.createRange();
      range.setStart(node, offset - length);
      range.setEnd(node, offset);
      return { el, range, typed: true };
    };
    const snip = data.snippets.filter(s => s.shortcut && before.endsWith(s.shortcut)).sort((a, b) => b.shortcut.length - a.shortcut.length)[0];
    if (snip && e.inputType === 'insertText') return expand(snip, spotFor(snip.shortcut.length));
    const token = suggest && Atajo.suggestToken(before, data.snippets.map(s => s.shortcut));
    if (!token) return;
    // Primero los de las carpetas de este sitio.
    const t = token.toLowerCase(), here = s => (siteFolders.has(s.folder || '') ? 0 : 1);
    const found = data.snippets.filter(s => s.shortcut.toLowerCase().startsWith(t)).sort((a, b) => here(a) - here(b) || a.shortcut.localeCompare(b.shortcut)).slice(0, 6);
    if (found.length) showMenu(found, spotFor(token.length), caretRect(el));
  }, true);

  // Posición del cursor. En input/textarea se mide con una copia invisible del texto.
  function caretRect(el) {
    if (docsInput) {
      const r = ui.querySelector('.kix-cursor-caret')?.getBoundingClientRect();
      return r?.height ? r : { left: 40, top: 40, bottom: 60 };
    }
    const box = el.getBoundingClientRect();
    if (!isText(el)) {
      const sel = el.getRootNode().getSelection?.() || getSelection();
      const r = sel.rangeCount && sel.getRangeAt(0).getBoundingClientRect();
      return r?.height ? r : box;
    }
    const css = getComputedStyle(el), copy = document.createElement('div'), caret = document.createElement('span');
    for (const p of ['font', 'padding', 'border', 'width', 'boxSizing', 'letterSpacing', 'lineHeight', 'textTransform', 'textIndent', 'overflowWrap']) copy.style[p] = css[p];
    Object.assign(copy.style, { position: 'fixed', left: box.left + 'px', top: box.top + 'px', visibility: 'hidden', whiteSpace: el.tagName === 'INPUT' ? 'pre' : 'pre-wrap' });
    copy.textContent = el.value.slice(0, el.selectionStart);
    caret.textContent = '\u200b';
    copy.append(caret);
    document.documentElement.append(copy);
    const r = caret.getBoundingClientRect();
    copy.remove();
    return { left: Math.min(r.left - el.scrollLeft, box.right), bottom: Math.min(r.bottom - el.scrollTop, box.bottom), top: r.top - el.scrollTop };
  }

  function showMenu(found, spot, at) {
    const host = document.createElement('atajo-menu');
    host.popover = 'manual'; // capa superior: queda por encima de modales de la web
    host.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      ul{color-scheme:light dark;list-style:none;margin:0;padding:5px;width:280px;background:#fff;color:#1e1b33;border:1px solid #d9d6ee;border-radius:12px;box-shadow:0 12px 32px #1e1b4b40;font:13px system-ui}
      li{display:flex;justify-content:space-between;gap:10px;padding:7px 9px;border-radius:8px;cursor:pointer;white-space:nowrap} li span{overflow:hidden;text-overflow:ellipsis}
      li[aria-selected=true]{background:#6366f126} code{opacity:.65} small{display:block;padding:4px 9px 2px;opacity:.55;font-size:11px}
      @media(prefers-color-scheme:dark){ul{background:#1b1a2e;color:#eceafc;border-color:#34314f}}
    </style><ul role="listbox"></ul>`;
    const ul = root.querySelector('ul');
    const items = found.map((s, i) => {
      const li = document.createElement('li'), name = document.createElement('span'), code = document.createElement('code');
      li.setAttribute('role', 'option');
      name.textContent = s.name;
      code.textContent = s.shortcut;
      li.append(name, code);
      li.onmousedown = e => { e.preventDefault(); if (e.isTrusted) choose(i); };
      ul.append(li);
      return li;
    });
    ul.append(Object.assign(document.createElement('small'), { textContent: 'Tab para insertar · ↑↓ para elegir · Esc para cerrar' }));
    ui.documentElement.append(host);
    root.querySelectorAll('style').forEach(s => Atajo.applyTheme(s.sheet, theme));
    host.showPopover();
    const { innerWidth, innerHeight } = ui.defaultView;
    host.style.left = Math.max(4, Math.min(at.left, innerWidth - 296)) + 'px';
    const height = ul.offsetHeight;
    host.style.top = (at.bottom + height + 6 > innerHeight ? Math.max(4, at.top - height - 6) : at.bottom + 6) + 'px';
    menu = { host, items, found, spot, index: 0, moved: false };
    mark(0);
  }
  function mark(i, moved = false) {
    menu.index = (i + menu.items.length) % menu.items.length;
    menu.moved ||= moved;
    menu.items.forEach((li, n) => li.setAttribute('aria-selected', n === menu.index));
  }
  function choose(i) {
    const { found, spot } = menu;
    hideMenu();
    restore(spot);
    expand(found[i], spot);
  }
  function hideMenu() { menu?.host.remove(); menu = null; }
  for (const type of ['mousedown', 'focusout', 'scroll']) addEventListener(type, e => { if (menu && !e.composedPath().includes(menu.host)) hideMenu(); }, true);

  // "Probar" del editor: inserta el snippet, aunque no esté guardado, en el campo de prueba.
  globalThis.atajoTry = (snip, el) => {
    if (busy) return;
    el.textContent = '';
    el.focus();
    expand(snip, { ...snapshot(el), test: true });
  };

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg.type === 'selection') {
      const el = active();
      reply(isText(el) ? el.value.slice(el.selectionStart, el.selectionEnd) : String(getSelection()));
      return;
    }
    const snip = data.snippets.find(s => s.id === msg.id);
    if (msg.type !== 'insert' || !snip) return;
    if (msg.compose) {
      newGmail().then(box => { reply(!!box); if (box) expand(snip, bodyStart(box), msg.values); });
      return true;
    }
    if (!last?.el.isConnected) return reply(false); // el buscador lo copia al portapapeles, o abre un email nuevo
    // En Gmail, un snippet con destinatarios no va en la barra de búsqueda.
    if (location.hostname === 'mail.google.com' && Atajo.isEmail(snip) && !last.el.isContentEditable && !gmailCompose(last.el)) return reply(false);
    const spot = 'start' in last || 'range' in last ? last : snapshot(last.el);
    expand(snip, spot, msg.values); // values: desde el historial, el formulario abre con lo de aquella vez
    reply(true);
  });

  async function call(msg) {
    const res = await chrome.runtime.sendMessage(msg);
    if (res.error) throw Error(res.error);
    return res.data;
  }
  function readClipboard() {
    const t = document.createElement('textarea');
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    t.focus();
    document.execCommand('paste');
    const v = t.value;
    t.remove();
    return v;
  }
  function site(what, selector) {
    if (selector) return document.querySelector(selector)?.innerText.trim() || '';
    return { url: location.href, domain: location.hostname, title: document.title, selection: String(getSelection()) }[what] || '';
  }

  async function expand(snip, spot, values = {}) {
    busy = true;
    typed = '';
    try {
      // Se expanden también los {import} para saber si hace falta el portapapeles.
      const bodies = [snip.body, snip.to || '', snip.cc || '', snip.subject || '', ...data.snippets.filter(s => snip.body.includes('{import')).map(s => s.body)];
      const clipboard = bodies.some(b => b.includes('{clipboard')) ? readClipboard() : '';
      const cache = new Map();
      const { counters = {} } = await chrome.storage.local.get('counters');
      const env = {
        values: { ...values }, counters, tables: data.tables, snippets: data.snippets, clipboard, site, final: false, html: snip.rich === 'html',
        fetch: req => { if (!cache.has(req.url)) cache.set(req.url, call({ type: 'fetch', req })); return cache.get(req.url); },
        ai: prompt => call({ type: 'ai', prompt }),
      };
      // En un email nuevo de Gmail también se completan Para, CC y Asunto.
      const compose = Atajo.isEmail(snip) && gmailCompose(spot.el);
      if (compose && !composeBody(compose).contains(spot.el)) {
        // El cursor estaba en Para, CC o Asunto: el texto va al cuerpo. El atajo se borra antes del formulario: si no, Gmail lo toma como destinatario.
        if (spot.typed) {
          restore(spot);
          if (spot.back) for (let i = 0; i < spot.back; i++) pressKey('backspace'); else document.execCommand('delete');
        }
        spot = bodyStart(compose);
      }
      const render = async env => {
        if (!compose) return Atajo.render(snip.body, env);
        const out = await Atajo.renderEmail(snip, env);
        return { ...out, parts: out.parts.body, mail: out.parts };
      };
      let out = await render(env);
      if (out.fields.length && !(await askForm(snip, env, render))) {
        restore(spot);
        // Al cancelar, el cursor queda después del atajo: si queda seleccionado, lo próximo que escribís lo borra.
        if (spot.typed && !spot.back) { if (isText(spot.el)) spot.el.setSelectionRange(spot.end, spot.end); else getSelection().collapseToEnd(); }
        return;
      }
      env.final = true;
      out = await render(env);
      if (out.warnings.length) throw Error(out.warnings.join('\n'));
      const missing = compose ? await fillGmail(compose, Atajo.emailFields(snip, out.mail)) : [];
      restore(spot);
      await play(out.parts, snip.rich, spot.back);
      const { fx = {} } = await chrome.storage.local.get('fx');
      celebrate({ ...fx, ...origin(), text: snip.name, doc: ui });
      const chars = out.parts.reduce((n, p) => n + (p.type === 'text' ? p.v.length : 0), 0);
      const { stats = {}, history = [], keepHistory } = await chrome.storage.local.get(['stats', 'history', 'keepHistory']);
      const s = stats[snip.id] || { uses: 0, saved: 0 };
      stats[snip.id] = { uses: s.uses + 1, saved: s.saved + Math.max(0, chars - snip.shortcut.length) };
      if (!spot.test) {
        const save = { stats };
        if (Object.keys(out.counters).length) save.counters = { ...(await chrome.storage.local.get('counters')).counters, ...out.counters };
        // Historial: los últimos 30, con lo que se completó en el formulario.
        if (keepHistory !== false) {
          const used = Object.fromEntries(out.fields.map(f => [f.name, env.values[f.name]]).filter(([, v]) => v !== undefined));
          save.history = [{ id: snip.id, at: Date.now(), values: used }, ...history].slice(0, 30);
        }
        await chrome.storage.local.set(save);
      }
      if (missing.length) alert(`Arbsnip: no pude completar ${missing.join(', ')}. Probá con el botón ✉ Email del buscador.`);
    } catch (e) {
      alert('Arbsnip: ' + e.message);
    } finally {
      busy = false;
    }
  }

  // Ventana de un email nuevo en Gmail. Con más de un cuerpo adentro ya es otra cosa: no hay que tocar otro borrador.
  // En una respuesta el asunto está oculto, y se inserta solo el cuerpo.
  function gmailCompose(el) {
    if (location.hostname !== 'mail.google.com') return null;
    for (let box = el.parentElement; box && box.querySelectorAll('[g_editable=true]').length < 2; box = box.parentElement) {
      const subject = box.querySelector('input[name=subjectbox]');
      if (subject && composeBody(box)) return subject.getClientRects().length ? box : null;
    }
    return null;
  }
  const composeBody = box => box.querySelector('[g_editable=true]');
  function bodyStart(box) {
    const el = composeBody(box), range = document.createRange();
    range.setStart(el, 0);
    return { el, range };
  }
  const press = el => { for (const type of ['mousedown', 'mouseup', 'click']) el?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); };
  // Toca "Redactar" y espera la ventana nueva. Si no aparece, el buscador abre el email en otra pestaña.
  async function newGmail() {
    const button = location.hostname === 'mail.google.com' && document.querySelector('.T-I.T-I-KE');
    if (!button) return null;
    const subjects = () => [...document.querySelectorAll('input[name=subjectbox]')], before = new Set(subjects());
    press(button);
    for (let i = 0; i < 40; i++) {
      await sleep(50);
      const box = subjects().filter(s => !before.has(s)).map(gmailCompose).find(Boolean);
      if (box) { await sleep(300); return box; } // Gmail lleva el cursor a Para un momento después
    }
    return null;
  }
  // Devuelve los campos que no pudo completar. Gmail convierte las direcciones en contactos al salir del campo.
  async function fillGmail(box, { to, cc, su }) {
    const missing = [];
    const input = k => [...box.querySelectorAll(`[name=${k}] input, textarea[name=${k}]`)].find(x => x.getClientRects().length);
    const wait = async k => { for (let i = 0; i < 10 && !input(k); i++) await sleep(50); return input(k); };
    // Al cerrarse el formulario, el campo puede tener el foco pero no el cursor: restore lo vuelve a poner.
    const type = (el, text) => { restore({ el, start: el.value.length, end: el.value.length }); return active() === el && document.execCommand('insertText', false, text); };
    if (to || cc) {
      // Con el cursor en el cuerpo, los destinatarios están plegados en un resumen.
      const summary = box.querySelector('.aoD');
      if (!input('to') && summary) { summary.focus(); press(summary); }
      const field = await wait('to');
      if (to && !(field && type(field, to))) missing.push('Para');
      if (cc) {
        if (!input('cc')) press([...box.querySelectorAll('[role=link]')].find(x => /^cc$/i.test(x.textContent.trim())));
        const field = await wait('cc');
        if (!(field && type(field, cc))) missing.push('CC');
      }
    }
    const subject = box.querySelector('input[name=subjectbox]');
    if (su && !subject.value && !type(subject, su)) missing.push('Asunto'); // un asunto ya escrito se respeta
    return missing;
  }

  // El confeti sale del cursor; si el campo no lo informa, del campo mismo.
  function origin() {
    if (docsInput) { const r = caretRect(); return { x: r.left, y: r.top }; }
    const el = active(), sel = getSelection();
    let r = el?.isContentEditable && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
    if (!r?.height) r = el?.getBoundingClientRect();
    return r?.height ? { x: r.left + Math.min(r.width / 2, 200), y: r.top + r.height / 2 } : {};
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const active = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

  async function play(parts, rich, back = 0) {
    // El atajo, si no se pudo seleccionar. Retroceso simulado: los editores que vacían el campo lo atienden ellos.
    if (back) await sleep(0); // que el editor termine de registrar la última tecla
    for (let i = 0; i < back; i++) pressKey('backspace');
    // Borra el atajo aunque el snippet no produzca texto.
    if (!parts.some(p => p.type === 'text' && p.v) && !collapsed()) document.execCommand('delete');
    let buffer = '', cursorAt = null;
    const flush = () => {
      if (!buffer) return;
      const el = active();
      if (docsInput) {
        const clip = new DataTransfer();
        clip.setData('text/plain', Atajo.asPlain(buffer, rich));
        if (rich) clip.setData('text/html', formView.sanitize(Atajo.asHtml(buffer, rich)));
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clip, bubbles: true, cancelable: true }));
      } else if (rich && el?.isContentEditable) document.execCommand('insertHTML', false, formView.sanitize(Atajo.asHtml(buffer, rich)));
      else document.execCommand('insertText', false, Atajo.asPlain(buffer, rich));
      if (cursorAt !== null) moveBack(Atajo.asPlain(buffer.slice(cursorAt), rich).length);
      buffer = ''; cursorAt = null;
    };
    for (const p of parts) {
      if (p.type === 'text') buffer += p.v;
      else if (p.type === 'cursor') cursorAt = buffer.length;
      else {
        flush();
        if (p.type === 'wait') await sleep(p.ms);
        else if (p.type === 'key') pressKey(p.v);
        else if (p.type === 'click' && ownPage) continue; // no apretar botones del propio editor
        else if (p.type === 'click') {
          const el = p.selector ? document.querySelector(p.selector) : active();
          if (!el) throw Error('No encontré ' + p.selector);
          el.click();
          if (isEditable(el)) el.focus();
        } else if (p.type === 'send') await call({ type: 'fetch', req: p.req });
        await sleep(50);
      }
    }
    flush();
  }
  function collapsed() {
    const el = active();
    return isText(el) ? el.selectionStart === el.selectionEnd : getSelection().isCollapsed;
  }
  // shortcut: cuenta caracteres del texto plano; con formato enriquecido el cursor puede quedar corrido.
  function moveBack(n) {
    const el = active();
    if (docsInput) for (let i = 0; i < n; i++) pressKey('left');
    else if (isText(el)) { const p = el.selectionStart - n; el.setSelectionRange(p, p); }
    else for (let i = 0; i < n; i++) getSelection().modify('move', 'backward', 'character');
  }
  // shortcut: los eventos sintéticos no activan atajos nativos del navegador; Tab y Enter se simulan a mano.
  function pressKey(combo) {
    const keys = combo.toLowerCase().split('-');
    const name = keys.pop();
    const key = { tab: 'Tab', enter: 'Enter', escape: 'Escape', esc: 'Escape', space: ' ', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', backspace: 'Backspace' }[name] || name;
    const el = active() || document.body;
    const opts = { key, bubbles: true, cancelable: true, composed: true, shiftKey: keys.includes('shift'), ctrlKey: keys.includes('ctrl'), altKey: keys.includes('alt'), metaKey: keys.includes('meta') || keys.includes('cmd') };
    // keyCode es viejo, pero Google Docs y otros editores lo siguen usando.
    opts.keyCode = opts.which = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] ?? key.toUpperCase().charCodeAt(0);
    const event = type => new KeyboardEvent(type, opts);
    const go = el.dispatchEvent(event('keydown'));
    if (go && !opts.ctrlKey && !opts.metaKey && !opts.altKey) {
      if (key === 'Tab') {
        const all = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[contenteditable=""],[contenteditable="true"],[tabindex]')]
          .filter(x => !x.disabled && (x.tabIndex >= 0 || (x.isContentEditable && !x.hasAttribute('tabindex'))) && x.getClientRects().length);
        all[(all.indexOf(el) + (opts.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      } else if (key === 'Enter') {
        if (el.tagName === 'INPUT') el.form?.requestSubmit();
        else if (el.tagName === 'BUTTON') el.click();
        else document.execCommand('insertLineBreak');
      } else if (key === 'Backspace') document.execCommand('delete');
      else if (key.length === 1) document.execCommand('insertText', false, key);
    }
    el.dispatchEvent(event('keyup'));
  }

  // Formulario en shadow DOM cerrado: la página no puede leerlo ni hacerle clic.
  function askForm(snip, env, render) {
    // Para, CC y Asunto van arriba del cuerpo, así se ven y se completan sus preguntas.
    const withMail = out => {
      if (!out.mail) return out.parts;
      const html = snip.rich === 'html', line = [['to', 'Para'], ['cc', 'CC'], ['subject', 'Asunto']].filter(([k]) => out.mail[k].length)
        .flatMap(([k, label]) => [{ type: 'text', v: label + ': ' }, ...out.mail[k].map(p => (html && p.type === 'text' ? { ...p, v: Atajo.escapeHtml(String(p.v)) } : p)), { type: 'text', v: html ? '<br>' : '\n' }]);
      return [...line, { type: 'text', v: html ? '<br>' : '\n' }, ...out.parts];
    };
    return new Promise(resolve => {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>${formView.CSS}
        dialog{width:min(540px,92vw);max-height:85vh;border:0;border-radius:18px;padding:0;font:14px system-ui;background:#fff;color:#1e1b33;box-shadow:0 24px 70px #1e1b4b55;overflow:auto;animation:in .22s cubic-bezier(.2,.9,.3,1.3)}
        @keyframes in{from{opacity:0;transform:translateY(14px) scale(.95)}} @media(prefers-reduced-motion:reduce){dialog{animation:none}}
        dialog::backdrop{background:#1e1b4b66;backdrop-filter:blur(3px)} p{color:#e11d48;margin:0 20px 12px;white-space:pre-wrap} p:empty{display:none} h3{margin:0;padding:18px 20px 6px;font-size:16px;font-weight:600}
        form>div{padding:14px 20px;max-height:52vh;overflow:auto}
        :focus-visible{outline:2px solid #6366f1;outline-offset:1px}
        footer{text-align:right;padding:0 20px 18px} button{padding:9px 18px;border:0;border-radius:10px;font:600 13px system-ui;cursor:pointer;margin-left:8px;background:#eeedf8;color:#1e1b33}
        button:disabled{opacity:.45;cursor:not-allowed}[value=ok]{background:#5b50e6;color:#fff}
        dialog{color-scheme:light dark}
        @media(prefers-color-scheme:dark){dialog{background:#1b1a2e;color:#eceafc;box-shadow:0 24px 70px #000a} dialog::backdrop{background:#0008}
        button{background:#2b2945;color:#eceafc}}
      </style><dialog><form method="dialog"><h3></h3><div></div><p role="alert"></p><footer><button value="no" formnovalidate>Cancelar</button><button value="ok">Insertar (Enter)</button></footer></form></dialog>`;
      const [dialog, form, box, warning, ok] = ['dialog', 'form', 'div', 'p', '[value=ok]'].map(s => root.querySelector(s));
      root.querySelector('h3').textContent = snip.name;
      let version = 0;
      const view = formView(box, env.values, update);
      async function update() {
        const mine = ++version;
        try {
          const out = await render({ ...env, inline: true });
          if (mine !== version) return;
          view({ ...out, parts: withMail(out) }, { rich: snip.rich ? t => formView.sanitize(Atajo.asHtml(t, snip.rich)) : null });
          warning.textContent = out.warnings.filter(w => !out.parts.some(p => p.type === 'error' && p.v === w)).map(w => '⚠ ' + w).join('\n');
          ok.disabled = out.warnings.length > 0;
        } catch (e) {
          warning.textContent = '⚠ ' + e.message;
          ok.disabled = true;
        }
      }
      for (const type of ['keydown', 'keyup', 'keypress', 'input']) host.addEventListener(type, e => e.stopPropagation());
      // Enter inserta (en un párrafo hace falta Ctrl). Sin esto, Enter activaría el primer botón: Cancelar.
      form.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.target.tagName === 'BUTTON' || (e.target.tagName === 'TEXTAREA' && !e.ctrlKey && !e.metaKey)) return;
        e.preventDefault();
        if (!ok.disabled) dialog.close('ok');
      });
      const done = ok => { closeForm = null; clearInterval(watch); host.remove(); resolve(ok); };
      // Si la web borra el formulario, no hay evento 'close' y los atajos quedarían trabados.
      const watch = setInterval(() => host.isConnected || done(false), 300);
      closeForm = () => dialog.close('no');
      dialog.addEventListener('close', () => done(dialog.returnValue === 'ok'));
      ui.documentElement.append(host);
      root.querySelectorAll('style').forEach(s => Atajo.applyTheme(s.sheet, theme));
      dialog.showModal();
      update().then(() => box.querySelector('input,select,textarea')?.focus());
    });
  }
})();
