// Barra de formato del editor visual: estilos, listas, colores, tablas, emojis, IA y buscar/reemplazar.
// Aplica los cambios con blocks.exec, que vuelve a la selección del texto antes de cada comando.
(function (root) {
  const EMOJIS = '😀 😊 😉 😍 🤔 😅 😂 🙏 👍 👋 👏 🙌 💪 👀 🎉 ✨ 🔥 ✅ ❌ ⚠️ ❗ ❓ 💡 📌 📎 📅 ⏰ 📞 📧 💬 📝 📦 🚚 💳 💰 🛒 🏠 ❤️ 💙 💚 ⭐ 🌟 ☀️ 🌙 ☕ 🍕 🎁 🚀'.split(' ');
  const COLORS = ['#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777', '#64748b', '#000000', '#ffffff'];
  const MARKS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e9d5ff'];
  const FONTS = [['', 'Fuente'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Tahoma', 'Tahoma'], ['Verdana', 'Verdana'], ['Times New Roman', 'Times'], ['Courier New', 'Courier']];
  const SIZES = [['', 'Tamaño'], ['2', 'Chica'], ['3', 'Normal'], ['4', 'Grande'], ['5', 'Muy grande'], ['6', 'Enorme']];
  const ALIGN = [['', 'Alinear'], ['justifyLeft', '⇤ Izquierda'], ['justifyCenter', '↔ Centro'], ['justifyRight', '⇥ Derecha'], ['justifyFull', '☰ Justificado']];
  // Íconos de trazo (sin emojis), con el color del texto.
  const PATHS = {
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    brush: '<path d="M14 4l6 6-8 8H6v-6z"/><path d="M4 20h4"/>',
    eraser: '<path d="M7 20h10M5 15l8-8 5 5-6 6H8z"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
  };
  const icon = name => Object.assign(document.createElement('span'), { className: 'ticon', innerHTML: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>` });
  const TOGGLES = ['bold', 'italic', 'underline', 'strikeThrough', 'insertOrderedList', 'insertUnorderedList', 'subscript', 'superscript'];

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function toolbar({ box, blocks, canvas, findbar, onCode, ai }) {
    let pop = null, painter = null;
    const closePop = () => { pop?.remove(); pop = null; };
    document.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target) && !e.target.closest?.('#' + box.id)) closePop(); });
    // Ventanita debajo de un botón de la barra.
    function popup(button, ...content) {
      closePop();
      pop = el('div', { className: 'toolpop' }, ...content);
      pop.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); closePop(); button.focus(); } };
      document.body.append(pop);
      const r = button.getBoundingClientRect();
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
      pop.style.top = r.bottom + 6 + 'px';
      pop.querySelector('input,textarea,button')?.focus();
    }
    const exec = (cmd, value) => { closePop(); blocks.exec(cmd, value); };
    // mousedown sin foco: así el botón no le saca la selección al texto.
    function button(label, title, onclick, extra = {}) {
      const b = el('button', { type: 'button', title, ariaLabel: title, onclick, ...extra }, label);
      b.onmousedown = e => e.preventDefault();
      return b;
    }
    function choose(options, title, apply) {
      const s = el('select', { title, ariaLabel: title }, ...options.map(([v, t]) => new Option(t, v)));
      s.onchange = () => { if (s.value) apply(s.value); s.value = ''; };
      return s;
    }
    const sep = () => el('span', { className: 'tsep' });
    const toggles = {};
    const toggle = (cmd, label, title) => (toggles[cmd] = button(label, title, () => exec(cmd)));

    function urlPrompt(b, title, placeholder, ok) {
      const input = el('input', { type: 'url', placeholder, ariaLabel: title });
      const go = () => { const v = input.value.trim(); if (v) ok(v); };
      input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
      popup(b, el('b', {}, title), input, el('button', { type: 'button', className: 'primary', onclick: go }, 'Listo'));
    }
    function link(b) {
      // Se mira ahora: al abrir la ventanita, la selección pasa a su campo y ya no se ve el texto elegido.
      const sel = getSelection(), onText = canvas.contains(sel.anchorNode) && !sel.isCollapsed;
      urlPrompt(b, 'Enlace', 'https://…', url => {
        if (!/^(https?:\/\/|mailto:)/i.test(url)) url = 'https://' + url;
        if (!onText) exec('insertHTML', `<a href="${Atajo.escapeHtml(url)}">${Atajo.escapeHtml(url)}</a>`); else exec('createLink', url);
      });
    }
    function image(b) {
      urlPrompt(b, 'Imagen (dirección https)', 'https://…/foto.png', url => {
        if (!/^https:\/\//i.test(url)) return alert('La imagen tiene que estar en una dirección https://');
        exec('insertImage', url);
      });
    }
    function colors(b, cmd, list, title) {
      popup(b, el('b', {}, title), el('div', { className: 'swatches' }, ...list.map(c => {
        const s = button('', c, () => exec(cmd, c));
        s.style.background = c;
        return s;
      })), button('Quitar', 'Quitar color', () => exec(cmd, cmd === 'foreColor' ? 'inherit' : 'transparent')));
    }
    function table(b) {
      const rows = el('input', { type: 'number', min: 1, max: 20, value: 2, ariaLabel: 'Filas' }), cols = el('input', { type: 'number', min: 1, max: 10, value: 2, ariaLabel: 'Columnas' });
      const go = () => {
        const cell = '<td style="border:1px solid #999;padding:4px 10px;width:80px">&nbsp;</td>';
        const r = Math.min(20, Math.max(1, +rows.value || 1)), c = Math.min(10, Math.max(1, +cols.value || 1));
        exec('insertHTML', `<table style="border-collapse:collapse">${`<tr>${cell.repeat(c)}</tr>`.repeat(r)}</table><br>`);
      };
      popup(b, el('b', {}, 'Tabla'), el('label', {}, 'Filas', rows), el('label', {}, 'Columnas', cols), el('button', { type: 'button', className: 'primary', onclick: go }, 'Insertar'));
    }
    function emoji(b) {
      popup(b, el('div', { className: 'emojis' }, ...EMOJIS.map(e => button(e, e, () => exec('insertText', e)))));
    }
    function write(b) {
      const ask = el('textarea', { rows: 3, placeholder: 'Ej.: respuesta amable para un cliente que pregunta por el envío', ariaLabel: 'Qué querés escribir' });
      const status = el('small', { role: 'status' });
      const go = el('button', { type: 'button', className: 'primary' }, 'Generar');
      go.onclick = async () => {
        if (!ask.value.trim()) return ask.focus();
        go.disabled = true;
        status.textContent = 'Escribiendo…';
        try { const text = await ai(ask.value.trim()); exec('insertText', text.trim()); }
        catch (e) { status.textContent = '⚠ ' + e.message; go.disabled = false; }
      };
      popup(b, el('b', {}, '✨ Escribir con IA'), el('small', {}, 'Usa tu clave de Ajustes › IA. Lo que se genera queda en el texto para que lo revises.'), ask, go, status);
    }
    // Copiar formato: se toma el estilo de lo seleccionado y se aplica a la próxima selección.
    function paint(b) {
      if (painter) { painter = null; b.setAttribute('aria-pressed', 'false'); return; }
      if (!canvas.contains(getSelection().anchorNode)) return alert('Primero seleccioná el texto que tiene el formato que querés copiar.');
      // El color y la fuente normales del editor no se copian: quedarían fijos (y en modo oscuro, blancos).
      const base = getComputedStyle(canvas), color = document.queryCommandValue('foreColor'), font = document.queryCommandValue('fontName');
      painter = { on: TOGGLES.slice(0, 4).concat('subscript', 'superscript').filter(c => document.queryCommandState(c)),
        foreColor: color !== base.color && color, hiliteColor: [base.backgroundColor, 'transparent', 'rgba(0, 0, 0, 0)'].includes(document.queryCommandValue('backColor')) ? '' : document.queryCommandValue('backColor'), fontName: font.replace(/"/g, '') !== base.fontFamily.replace(/"/g, '') && font };
      b.setAttribute('aria-pressed', 'true');
    }
    canvas.addEventListener('mouseup', () => {
      if (!painter || getSelection().isCollapsed) return;
      const p = painter;
      painter = null;
      paintButton.setAttribute('aria-pressed', 'false');
      blocks.exec('removeFormat');
      for (const c of p.on) blocks.exec(c);
      if (p.foreColor) blocks.exec('foreColor', p.foreColor);
      if (p.hiliteColor) blocks.exec('hiliteColor', p.hiliteColor);
      if (p.fontName) blocks.exec('fontName', p.fontName.replace(/"/g, ''));
    });

    const code = button('Código', 'Ver y editar el código del snippet', () => onCode(), { className: 'tcode' });
    const paintButton = button(icon('brush'), 'Copiar formato: seleccioná el texto con el estilo, tocá acá y después seleccioná a dónde aplicarlo', e => paint(e.currentTarget));
    // Fila principal: lo más usado. El resto, en "Más formato" (misma barra, segunda fila).
    const extra = el('div', { className: 'textra', hidden: true, role: 'group', ariaLabel: 'Más formato' },
      toggle('strikeThrough', el('s', {}, 'S'), 'Tachado'), button(icon('image'), 'Imagen', e => image(e.currentTarget)),
      button(el('span', { className: 'tmark' }, 'A'), 'Resaltar', e => colors(e.currentTarget, 'hiliteColor', MARKS, 'Resaltado')), sep(),
      choose(ALIGN, 'Alineación', v => exec(v)), choose(FONTS, 'Fuente', v => exec('fontName', v)), choose(SIZES, 'Tamaño', v => exec('fontSize', v)), sep(),
      toggle('subscript', el('span', {}, 'x', el('sub', {}, '2')), 'Subíndice'), toggle('superscript', el('span', {}, 'x', el('sup', {}, '2')), 'Superíndice'), sep(),
      button(icon('eraser'), 'Quitar formato', () => exec('removeFormat')), paintButton, sep(),
      button(icon('smile'), 'Emoji', e => emoji(e.currentTarget)), button(icon('search'), 'Buscar y reemplazar (Ctrl+F)', () => openFind()));
    const more = button(el('span', {}, 'Más formato', icon('chevron')), 'Más formato', () => {
      extra.hidden = !extra.hidden;
      more.setAttribute('aria-expanded', String(!extra.hidden));
    }, { className: 'tmore' });
    more.setAttribute('aria-expanded', 'false');
    const formatting = [
      toggle('bold', el('b', {}, 'B'), 'Negrita (Ctrl+B)'), toggle('italic', el('i', {}, 'I'), 'Cursiva (Ctrl+I)'), toggle('underline', el('u', {}, 'U'), 'Subrayado (Ctrl+U)'),
      button(icon('link'), 'Enlace', e => link(e.currentTarget)),
      button(el('span', { className: 'tcolor' }, 'A'), 'Color del texto', e => colors(e.currentTarget, 'foreColor', COLORS, 'Color del texto')), sep(),
      toggle('insertUnorderedList', icon('ul'), 'Lista con viñetas'), toggle('insertOrderedList', '1.', 'Lista numerada'), button(icon('table'), 'Tabla', e => table(e.currentTarget)), sep(),
      more, button(el('span', {}, icon('sparkle'), 'Escribir con IA'), 'Generar texto con IA', e => write(e.currentTarget), { className: 'tai' }),
    ];
    box.append(...formatting, el('span', { className: 'tgrow' }), code, extra);

    document.addEventListener('selectionchange', () => {
      if (!canvas.contains(getSelection().anchorNode)) return;
      for (const [cmd, b] of Object.entries(toggles)) b.setAttribute('aria-pressed', String(document.queryCommandState(cmd)));
    });

    // ----- buscar y reemplazar (en el texto, no en las etiquetas) -----
    const [q, r, next, all, count, close] = ['#findq', '#findr', '#findnext', '#findall', '#findn', '#findclose'].map(s => findbar.querySelector(s));
    const texts = () => {
      const walker = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest('.tag') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      const out = [];
      while (walker.nextNode()) out.push(walker.currentNode);
      return out;
    };
    const hits = () => {
      const needle = q.value.toLowerCase();
      return needle ? texts().flatMap(node => { const out = [], hay = node.data.toLowerCase(); for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) out.push([node, i]); return out; }) : [];
    };
    let at = -1;
    function openFind() { findbar.hidden = false; q.focus(); q.select(); }
    q.oninput = () => { at = -1; count.textContent = q.value ? `${hits().length} encontrados` : ''; };
    next.onclick = () => {
      const list = hits();
      if (!list.length) { count.textContent = 'No hay coincidencias'; return; }
      at = (at + 1) % list.length;
      const [node, i] = list[at], range = document.createRange();
      range.setStart(node, i); range.setEnd(node, i + q.value.length);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      node.parentElement.scrollIntoView({ block: 'nearest' });
      count.textContent = `${at + 1} de ${list.length}`;
    };
    all.onclick = () => {
      const list = hits();
      for (const [node, i] of list.reverse()) node.replaceData(i, q.value.length, r.value);
      count.textContent = `${list.length} reemplazados`;
      if (list.length) blocks.changed();
    };
    for (const input of [q, r]) input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); next.click(); } else if (e.key === 'Escape') close.click(); };
    close.onclick = () => { findbar.hidden = true; canvas.focus(); };
    canvas.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); } });

    return {
      // En modo Código la barra de formato no aplica: queda solo el botón para volver.
      codeMode(on) {
        code.setAttribute('aria-pressed', String(on));
        code.textContent = on ? 'Volver al editor' : 'Código';
        for (const n of box.querySelectorAll('button, select')) if (n !== code) n.disabled = on;
        if (on) { findbar.hidden = true; extra.hidden = true; more.setAttribute('aria-expanded', 'false'); closePop(); }
      },
    };
  }
  root.toolbar = toolbar;
})(globalThis);
