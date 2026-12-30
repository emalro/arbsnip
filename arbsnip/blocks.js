// Editor de bloques. El código del snippet sigue siendo lo que se guarda: los bloques lo leen y lo escriben.
(function (root) {
  const engine = typeof module !== 'undefined' ? require('./engine.js') : root.Atajo;
  const CONTAINERS = ['if', 'repeat', 'formtoggle', 'note'];
  const FIELDS = ['formtext', 'formparagraph', 'formmenu', 'formtoggle', 'formdate'];

  // ---------- modelo (sin DOM) ----------
  function parse(src) {
    engine.parse(src); // lanza el error si faltan cierres
    const tokens = engine.tokenize(src);
    let i = 0;
    function list(ends) {
      const out = [];
      while (i < tokens.length && !ends.includes(tokens[i].cmd)) {
        const t = tokens[i++];
        if (!t.cmd) out.push({ cmd: 'text', src: t.src });
        else if (t.cmd === 'if') {
          const node = { cmd: 'if', branches: [] };
          let head = t;
          do {
            node.branches.push({ head: head.src, cmd: head.cmd, body: list(['elseif', 'else', 'endif']) });
            head = tokens[i++];
          } while (head.cmd !== 'endif');
          node.end = head.src;
          out.push(node);
        } else if (CONTAINERS.includes(t.cmd) && (t.cmd !== 'formtoggle' || closes(i))) {
          const node = { cmd: t.cmd, src: t.src, body: list(['end' + t.cmd]) };
          node.end = tokens[i++].src;
          out.push(node);
        } else out.push({ cmd: t.cmd, src: t.src });
      }
      return out;
    }
    function closes(from) {
      const next = tokens.slice(from).find(t => t.cmd === 'formtoggle' || t.cmd === 'endformtoggle');
      return next?.cmd === 'endformtoggle';
    }
    return list([]);
  }
  const serialize = nodes => nodes.map(n => (n.branches ? n.branches.map(b => b.head + serialize(b.body)).join('') + n.end
    : n.body ? n.src + serialize(n.body) + n.end : n.src)).join('');

  const plainText = src => engine.tokenize(src).map(t => t.text ?? t.src).join('');
  const escapeText = s => s.replace(/[{}]/g, '\\$&');
  // Valor de un ajuste: se escapa el texto y se respetan los comandos anidados.
  const escapeArg = v => engine.tokenize(v).map(t => (t.cmd ? t.src : t.text.replace(/[\\;{}"]/g, '\\$&'))).join('');

  const SETTING = /^\s*(name|default|cols|rows|multiple|shift|at|selector|path|method|body)\s*=(?!=)\s*/;
  function readArgs(src) {
    const raw = src.slice(1, -1).replace(/^[a-z]+:?/, '').trim();
    const pos = [], set = {};
    for (const a of raw ? engine.splitArgs(raw) : []) {
      const m = a.match(SETTING);
      if (m) set[m[1]] = a.slice(m[0].length).trim(); else pos.push(a.trim());
    }
    return { pos, set };
  }
  function writeArgs(cmd, { pos, set }) {
    const args = [...Object.entries(set).filter(([, v]) => v !== '').map(([k, v]) => `${k}=${escapeArg(v)}`), ...pos.filter(p => p !== '').map(escapeArg)];
    return args.length ? `{${cmd}: ${args.join('; ')}}` : `{${cmd}}`;
  }
  const exprOf = src => src.slice(1, -1).replace(/^(=|if:|elseif:|run:|repeat:)/, '').trim();

  // ---------- condiciones y cálculos en palabras ----------
  const ref = name => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) ? name : '`' + name + '`');
  const unref = s => s.replace(/^`|`$/g, '');
  const literal = v => (/^-?\d+(\.\d+)?$/.test(v) ? v : `"${v.replace(/[\\"]/g, '\\$&')}"`);
  const unliteral = s => (s.startsWith('"') ? s.slice(1, -1).replace(/\\(.)/g, '$1') : s);
  const REF = '(`[^`]+`|[\\p{L}_][\\p{L}\\p{N}_]*)', NUM = '-?\\d+(?:\\.\\d+)?', VAL = `(${NUM}|"(?:\\\\.|[^"\\\\])*")`, OPERAND = `(\`[^\`]+\`|[\\p{L}_][\\p{L}\\p{N}_]*|${NUM})`;
  const rx = s => new RegExp(`^${s}$`, 'u');
  const condition = {
    read(e) {
      let m = e.match(rx(`${REF}\\s*(!=|>=|<=|=|>|<)\\s*${VAL}`));
      if (m) return { field: unref(m[1]), op: m[2], value: unliteral(m[3]) };
      m = e.match(rx(`contains\\(\\s*${REF}\\s*,\\s*${VAL}\\s*\\)`));
      return m && { field: unref(m[1]), op: 'contains', value: unliteral(m[2]) };
    },
    write: c => (c.op === 'contains' ? `contains(${ref(c.field)}, ${literal(c.value)})` : `${ref(c.field)} ${c.op} ${literal(c.value)}`),
  };
  const calc = {
    read(e) {
      const round = e.match(/^round\((.*),\s*2\)$/);
      const m = (round ? round[1] : e).trim().match(rx(`${OPERAND}\\s*([-+*/])\\s*${OPERAND}`));
      return m && { a: unref(m[1]), op: m[2], b: unref(m[3]), round: !!round };
    },
    write(c) {
      const side = v => (/^-?\d+(\.\d+)?$/.test(v) ? v : ref(v));
      const e = `${side(c.a)} ${c.op} ${side(c.b)}`;
      return c.round ? `round(${e}, 2)` : e;
    },
  };

  const walk = (nodes, fn) => { for (const n of nodes) { fn(n); for (const b of n.branches || (n.body ? [n] : [])) walk(b.body, fn); } };
  function fieldNames(nodes) {
    const names = [];
    walk(nodes, n => { if (FIELDS.includes(n.cmd)) { const name = readArgs(n.src).set.name; if (name && !names.includes(name)) names.push(name); } });
    return names;
  }
  // Al renombrar un dato se actualizan las fórmulas que lo usan (sin tocar los textos entre comillas).
  function rename(nodes, from, to) {
    const re = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|`([^`]*)`|(?<![\p{L}\p{N}_.])([\p{L}_][\p{L}\p{N}_]*)(?![\p{L}\p{N}_]|\s*\()/gu;
    const fix = head => head.replace(/^(\{(?:=|if:|elseif:|run:|repeat:))([\s\S]*)\}$/, (all, open, body) =>
      open + body.replace(re, (m, str, quoted, id) => (!str && (quoted ?? id) === from ? ref(to) : m)) + '}');
    walk(nodes, n => {
      if (n.branches) for (const b of n.branches) b.head = fix(b.head);
      else if (['=', 'run', 'repeat'].includes(n.cmd)) n.src = fix(n.src);
    });
  }

  const model = { parse, serialize, plainText, escapeText, readArgs, writeArgs, condition, calc, fieldNames, rename };
  if (typeof module !== 'undefined') { module.exports = model; return; }

  // ---------- interfaz ----------
  // El snippet se escribe como texto y cada función es una etiqueta; al tocarla se abren sus opciones.
  const PALETTE = [
    ['Preguntar', 'form', [['✏️ Pregunta corta', 'Pide un dato de una línea', '{formtext: name=#}'], ['📄 Respuesta larga', 'Pide varias líneas', '{formparagraph: name=#}'], ['🔽 Lista de opciones', 'Elegir de una lista', '{formmenu: name=#; Opción 1; Opción 2}'], ['☑️ Casilla', 'Incluye algo solo si la marcás', '{formtoggle: name=#}{endformtoggle}'], ['📅 Elegir fecha', 'Muestra un calendario', '{formdate: DD/MM/YYYY; name=#; default=hoy()}']]],
    ['Decidir', 'logic', [['🔀 Si…', 'Muestra algo según una respuesta', '{if: # = ""}{endif}'], ['🔁 Repetir', 'Repite lo de adentro', '{repeat: 3}{endrepeat}'], ['⛔ Bloquear', 'Avisa y no deja insertar', '{error: Revisá los datos}']]],
    ['Automático', 'data', [['💬 Repetir respuesta', 'Vuelve a escribir un dato', '{=#}'], ['🧮 Calcular', 'Suma, resta, multiplica o divide', '{=1 + 1}'], ['🕒 Fecha de hoy', 'Fecha u hora actual', '{time: DD/MM/YYYY}'], ['📋 Portapapeles', 'Pega lo que copiaste', '{clipboard}'], ['📍 Cursor', 'Dónde queda el cursor al terminar', '{cursor}'], ['🔢 Contador', 'Número que sube cada vez que lo insertás', '{counter: casos}'], ['🌐 Datos de la página', 'Título o dirección', '{site: title}'], ['🧩 Otro snippet', 'Inserta otro dentro', '{import: }']]],
    ['Acciones', 'auto', [['⌨️ Apretar tecla', 'Por ejemplo Tab o Enter', '{key: tab}'], ['🖱️ Hacer clic', 'En un botón de la página', '{click}'], ['⏱️ Esperar', 'Pausa en segundos', '{wait: 1s}'], ['✨ Pedir a la IA', 'Necesita tu clave', '{ai: Escribí un saludo}']]],
  ];
  const LOOK = {
    formtext: ['✏️', 'Pregunta corta', 'form'], formparagraph: ['📄', 'Respuesta larga', 'form'], formmenu: ['🔽', 'Lista de opciones', 'form'], formtoggle: ['☑️', 'Casilla', 'form'], endformtoggle: ['', 'fin casilla', 'form'], formdate: ['📅', 'Elegir fecha', 'form'],
    if: ['🔀', 'Si', 'logic'], elseif: ['', 'si no, si', 'logic'], else: ['', 'si no', 'logic'], endif: ['', 'fin si', 'logic'], repeat: ['🔁', 'Repetir', 'logic'], endrepeat: ['', 'fin repetir', 'logic'], error: ['⛔', 'Bloquear', 'logic'],
    '=': ['🧮', 'Calcular', 'data'], run: ['⚙️', 'Variable', 'data'], time: ['🕒', 'Fecha de hoy', 'data'], clipboard: ['📋', 'Portapapeles', 'data'], cursor: ['📍', 'Cursor', 'data'], counter: ['🔢', 'Contador', 'data'], site: ['🌐', 'Datos de la página', 'data'], import: ['🧩', 'Otro snippet', 'data'], note: ['🗒️', 'Nota', 'text'], endnote: ['', 'fin nota', 'text'],
    key: ['⌨️', 'Apretar tecla', 'auto'], click: ['🖱️', 'Hacer clic', 'auto'], wait: ['⏱️', 'Esperar', 'auto'], ai: ['✨', 'Pedir a la IA', 'web'], urlload: ['🌍', 'Traer de web', 'web'], urlsend: ['📤', 'Enviar a web', 'web'],
  };
  // Menú de "Fecha de hoy": cada formato con un ejemplo de hoy.
  const DATE_MENU = [['dddd D [de] MMMM [de] YYYY', 'Fecha larga'], ['DD/MM/YYYY', 'Fecha corta'], ['YYYY-MM-DD', 'Fecha ISO'], ['D [de] MMMM', 'Día y mes'], null,
    ['YYYY', 'Año'], ['YY', 'Año corto'], null, ['MMMM', 'Mes'], ['dddd', 'Día de la semana'], null, ['MM', 'Mes (01-12)'], ['DD', 'Día (01-31)'], null,
    ['M', 'Mes (1-12)'], ['D', 'Día (1-31)'], null, ['HH:mm', 'Hora (24 h)'], ['h:mm A', 'Hora (12 h)']];
  const FORMATS = [['DD/MM/YYYY', '31/12/2026'], ['D [de] MMMM', '31 de diciembre'], ['dddd D [de] MMMM', 'jueves 31 de diciembre'], ['YYYY-MM-DD', '2026-12-31'], ['HH:mm', 'hora (23:59)']];
  const OPS = [['=', 'es'], ['!=', 'no es'], ['contains', 'contiene'], ['>', 'es mayor que'], ['<', 'es menor que'], ['>=', 'es al menos'], ['<=', 'es como mucho']];

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  // Texto corto que muestra cada etiqueta.
  function summary(cmd, src) {
    const [, title] = LOOK[cmd] || ['', cmd];
    const e = exprOf(src);
    let detail = '';
    if (cmd === 'if' || cmd === 'elseif') { const c = condition.read(e); detail = c ? `${c.field} ${OPS.find(o => o[0] === c.op)[1]} ${c.value || '…'}` : e; }
    else if (cmd === '=') detail = unref(e).replace(/\*/g, '×').replace(/\//g, '÷');
    else if (cmd === 'repeat') detail = /^\d+$/.test(e) ? `${e} veces` : e;
    else if (!/^(end|else|note|clipboard|cursor|run|url)/.test(cmd)) { const a = readArgs(src); detail = a.set.name || a.pos[0] || a.set.selector || ''; }
    const label = cmd === '=' || (detail && /^form/.test(cmd)) ? detail : detail ? `${title}: ${detail}` : title;
    return (label.length > 40 ? label.slice(0, 39) + '…' : label).trim(); // el tipo lo dice el color de la etiqueta
  }

  function editor({ palette, canvas, onChange, snippets }) {
    let caret = null, drag = null, pop = null, popChip = null;
    const VOID = ['BR', 'IMG', 'HR'];
    canvas.contentEditable = 'true';
    canvas.spellcheck = false;

    const isChip = n => n.nodeType === 1 && n.classList.contains('tag');
    const chips = () => [...canvas.querySelectorAll('.tag')];
    // Con formato (negrita, colores, listas…) se guarda HTML; si no, texto. Las etiquetas son siempre su código.
    const formatted = () => !!canvas.querySelector(':scope *:not(.tag):not(br)');
    function serializeDom(node = canvas, html = formatted()) {
      let out = '';
      node.childNodes.forEach(n => {
        if (n.nodeType === 3) out += escapeText(html ? engine.escapeHtml(n.data).replace(/\n/g, '<br>') : n.data);
        else if (isChip(n)) out += n.dataset.src;
        else if (n.tagName === 'BR') { if (n !== canvas.lastChild) out += html ? '<br>' : '\n'; } // el último es de relleno
        else if (html) {
          const tag = n.tagName.toLowerCase(), attrs = [...n.attributes].map(a => ` ${a.name}="${escapeText(engine.escapeHtml(a.value))}"`).join('');
          out += `<${tag}${attrs}>` + (VOID.includes(n.tagName) ? '' : serializeDom(n, true) + `</${tag}>`);
        } else out += (n.tagName === 'DIV' && out ? '\n' : '') + serializeDom(n, false);
      });
      return out;
    }
    const names = () => [...new Set(engine.tokenize(serializeDom()).filter(t => FIELDS.includes(t.cmd)).map(t => readArgs(t.src).set.name).filter(Boolean))];
    function changed() {
      // Si borraste la apertura o el cierre de un bloque, se va también su pareja.
      for (const chip of chips()) if (chip.group && !(chip.group[0].isConnected && chip.group.at(-1).isConnected)) chip.group.forEach(c => c.remove());
      if (canvas.lastChild?.nodeName !== 'BR') canvas.append(document.createElement('br'));
      const html = formatted(), code = serializeDom(canvas, html);
      canvas.classList.toggle('blank', !code);
      onChange(code, html);
    }

    function makeChip(cmd, src) {
      const chip = el('span', { className: `tag b-${(LOOK[cmd] || [])[2] || 'web'}`, contentEditable: 'false', tabIndex: 0, draggable: true, role: 'button' });
      chip.dataset.cmd = cmd;
      paintChip(chip, src);
      chip.onclick = () => open(chip);
      chip.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(chip); } };
      chip.ondragstart = e => startDrag(e, { chip });
      chip.ondragend = () => (drag = null);
      return chip;
    }
    function paintChip(chip, src) {
      chip.dataset.src = src;
      chip.textContent = summary(chip.dataset.cmd, src);
    }
    // Une apertura, "si no" y cierre de cada bloque.
    function pair(list) {
      const stack = [];
      for (const chip of list) {
        const cmd = chip.dataset.cmd;
        chip.group = null;
        if (['if', 'repeat', 'formtoggle', 'note'].includes(cmd)) stack.push([chip]);
        else if (cmd === 'else' || cmd === 'elseif') stack.at(-1)?.push(chip);
        else if (cmd.startsWith('end')) {
          const i = stack.findLastIndex(g => 'end' + g[0].dataset.cmd === cmd);
          if (i < 0) continue;
          const group = [...stack[i], chip];
          stack.length = i;
          group.forEach(c => (c.group = group));
        }
      }
    }
    function fragment(code) {
      const f = document.createDocumentFragment();
      for (const t of engine.tokenize(code)) {
        if (t.cmd) { f.append(makeChip(t.cmd, t.src)); continue; }
        t.text.split('\n').forEach((line, i) => { if (i) f.append(document.createElement('br')); if (line) f.append(line); });
      }
      return f;
    }
    // Snippet HTML: los comandos se marcan, se limpia el HTML y las marcas pasan a ser etiquetas.
    // shortcut: un comando dentro de un atributo (href="{=url}") se pierde en modo Visual; en modo Código anda.
    function htmlFragment(code) {
      const tokens = engine.tokenize(code), cmds = [];
      const tpl = document.createElement('template');
      tpl.innerHTML = root.formView.sanitize(tokens.map(t => (t.cmd ? `\uE000${cmds.push(t) - 1}\uE001` : t.text)).join(''));
      const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT), texts = [];
      while (walker.nextNode()) texts.push(walker.currentNode);
      for (const node of texts) {
        if (!node.data.includes('\uE000')) continue;
        node.replaceWith(...node.data.split(/\uE000(\d+)\uE001/).map((part, i) => (i % 2 ? makeChip(cmds[part].cmd, cmds[part].src) : part)).filter(p => p !== ''));
      }
      return tpl.content;
    }

    // ----- cursor, inserción y arrastre -----
    document.addEventListener('selectionchange', () => {
      const sel = getSelection();
      if (sel.rangeCount && canvas.contains(sel.anchorNode)) caret = sel.getRangeAt(0).cloneRange();
    });
    function place(range) {
      // Nunca dentro de una etiqueta.
      const chip = (range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer).closest?.('.tag');
      if (chip) { range.setStartAfter(chip); range.collapse(true); }
      return range;
    }
    function current() {
      const sel = getSelection();
      if (sel.rangeCount && canvas.contains(sel.anchorNode)) return place(sel.getRangeAt(0).cloneRange());
      if (caret && canvas.contains(caret.startContainer)) return place(caret);
      const range = document.createRange();
      range.selectNodeContents(canvas);
      if (canvas.lastChild?.nodeName === 'BR') range.setEndBefore(canvas.lastChild);
      range.collapse(false);
      return range;
    }
    function moveCaret(node, offset) {
      canvas.focus();
      getSelection().collapse(node, offset);
    }
    function insert(code, range) {
      const known = names();
      let n = 1;
      while (known.includes(`dato${n}`)) n++;
      const isNew = /name=#/.test(code);
      code = code.replace('#', isNew ? `dato${n}` : known[0] || 'dato1');
      const parts = fragment(code), added = [...parts.childNodes];
      // Un bloque envuelve el texto que tengas seleccionado.
      const wraps = added.length === 2 && added[1].dataset?.cmd?.startsWith('end');
      const inner = wraps && !range.collapsed ? range.extractContents() : null;
      range.deleteContents();
      if (wraps) {
        const middle = inner || document.createTextNode(' texto ');
        added[0].after(middle);
      }
      range.insertNode(parts);
      pair(chips());
      const last = added.at(-1);
      canvas.normalize();
      moveCaret(canvas, [...canvas.childNodes].indexOf(last) + 1);
      changed();
      if (added[0].dataset) open(added[0]); // siempre se abre: así sabés qué completar
    }
    function startDrag(e, what) {
      drag = what;
      close();
      e.stopPropagation();
      e.dataTransfer.setData('application/x-atajo', '1');
      e.dataTransfer.effectAllowed = 'copyMove';
    }
    canvas.ondragover = e => { if (drag) e.preventDefault(); };
    canvas.ondrop = e => {
      if (!drag) return;
      e.preventDefault();
      const d = drag;
      drag = null;
      const hit = document.caretRangeFromPoint(e.clientX, e.clientY);
      const range = hit && canvas.contains(hit.startContainer) ? place(hit) : current();
      if (d.code) return insert(d.code, range);
      range.insertNode(d.chip);
      changed();
    };
    canvas.addEventListener('input', changed);
    canvas.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target !== canvas) return;
      if (getSelection().anchorNode?.parentElement?.closest('li')) return; // en una lista, Enter agrega un ítem
      e.preventDefault();
      document.execCommand('insertLineBreak');
      changed();
    });
    canvas.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });

    for (const [group, kind, items] of PALETTE) {
      palette.append(el('h4', { textContent: group }));
      for (const [label, help, code] of items) {
        const [icon, ...words] = label.split(' ');
        const button = el('button', { type: 'button', className: `cmd b-${kind}`, title: 'Clic para agregar, o arrastrá', draggable: true },
          el('span', { className: 'cdot', ariaHidden: 'true' }), el('span', {}, el('b', { textContent: words.join(' ') }), el('small', { textContent: help })));
        button.dataset.find = `${label} ${help} ${code}`.toLowerCase();
        button.onclick = () => (code.startsWith('{time:') ? dateMenu(button) : insert(code, current()));
        button.ondragstart = e => startDrag(e, { code });
        button.ondragend = () => (drag = null);
        palette.append(button);
      }
    }
    function dateMenu(button) {
      close();
      const at = current(), today = new Date();
      const items = DATE_MENU.map(f => (f ? el('button', { type: 'button', role: 'menuitem', onclick: () => { close(); insert(`{time: ${f[0]}}`, at); } },
        el('span', { textContent: f[1] }), el('small', { textContent: engine.formatDate(today, f[0]) })) : el('hr')));
      pop = el('div', { className: 'pop datemenu b-data', role: 'menu', ariaLabel: 'Formato de fecha' }, ...items);
      pop.onkeydown = e => { if (e.key === 'Escape') { close(); button.focus(); } };
      document.body.append(pop);
      const r = button.getBoundingClientRect();
      pop.style.position = 'fixed';
      pop.style.left = Math.max(8, r.left - pop.offsetWidth - 12) + 'px';
      pop.style.top = Math.max(8, Math.min(r.top, innerHeight - pop.offsetHeight - 8)) + 'px';
      pop.querySelector('button').focus();
    }

    // ----- panel de opciones -----
    function close() { pop?.remove(); popChip?.classList.remove('open'); pop = popChip = null; }
    function open(chip) {
      close();
      const cmd = chip.dataset.cmd;
      const node = { cmd, src: chip.dataset.src };
      const repeatsField = cmd === '=' && names().includes(unref(exprOf(node.src)));
      const body = el('div', { className: 'bbody' }, ...controls(node, repeatsField));
      const [, title, kind] = LOOK[cmd] || ['', cmd, 'web'];
      pop = el('div', { className: `pop b-${kind || 'web'}` }, el('div', { className: 'bhead' }, el('span', { className: 'cdot', ariaHidden: 'true' }), el('span', { textContent: repeatsField ? 'Repetir respuesta' : title }),
        el('button', { type: 'button', textContent: '✕', ariaLabel: 'Cerrar', onclick: close })), body);
      // Cada cambio de un control actualiza node.src; acá se vuelca a la etiqueta.
      const apply = () => { if (node.src !== chip.dataset.src) { paintChip(chip, node.src); changed(); } };
      pop.addEventListener('input', e => { e.stopPropagation(); apply(); });
      pop.onkeydown = e => {
        if (e.key === 'Escape' || (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); close(); chip.focus(); }
      };
      const actions = el('div', { className: 'pactions' });
      if (cmd === 'if' && chip.group && !chip.group.some(c => c.dataset.cmd === 'else')) {
        actions.append(el('button', { type: 'button', textContent: '+ Agregar "si no"', onclick: () => {
          const other = makeChip('else', '{else}');
          chip.group.at(-1).before(other, document.createTextNode(' texto '));
          pair(chips()); close(); changed();
        } }));
      }
      actions.append(el('button', { type: 'button', className: 'danger', textContent: 'Quitar', title: 'Quita la función; el texto de adentro queda', onclick: () => {
        (chip.group && cmd !== 'else' && cmd !== 'elseif' ? chip.group : [chip]).forEach(c => c.remove());
        close(); changed();
      } }));
      pop.append(actions);
      canvas.parentNode.append(pop);
      popChip = chip;
      chip.classList.add('open');
      const box = canvas.parentNode.getBoundingClientRect(), r = chip.getBoundingClientRect();
      pop.style.left = Math.max(0, Math.min(r.left - box.left, box.width - pop.offsetWidth)) + 'px';
      pop.style.top = r.bottom - box.top + 6 + 'px';
      pop.querySelector('input,select,textarea')?.focus();
      pop.scrollIntoView({ block: 'nearest' });
    }
    document.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target) && e.target !== popChip) close(); });

    function renameEverywhere(from, to) {
      for (const chip of chips()) {
        const cmd = chip.dataset.cmd, node = cmd === 'if' || cmd === 'elseif' ? { branches: [{ head: chip.dataset.src, body: [] }] } : { cmd, src: chip.dataset.src };
        rename([node], from, to);
        paintChip(chip, node.branches ? node.branches[0].head : node.src);
      }
      changed();
    }

    // ----- controles de cada bloque -----
    const labeled = (text, control) => el('label', {}, el('span', { textContent: text }), control);
    function input(value, onInput, props = {}) {
      const { list, ...rest } = props;
      const c = el(props.rows ? 'textarea' : 'input', { ...rest, value });
      if (list) c.setAttribute('list', list);
      c.oninput = () => onInput(c.value);
      return c;
    }
    function select(value, options, onInput) {
      const c = el('select', {}, ...options.map(([v, t]) => new Option(t, v)));
      if (!options.some(o => o[0] === value)) c.add(new Option(value || '(elegir)', value));
      c.value = value;
      c.oninput = () => onInput(c.value);
      return c;
    }
    function fieldSelect(value, onInput) {
      return select(value, names().map(n => [n, n]), onInput);
    }
    function conditionUI(holder) {
      const cmd = holder.cmd;
      const put = e => (holder.src = `{${cmd}: ${e}}`);
      const c = condition.read(exprOf(holder.src));
      if (!c) return [input(exprOf(holder.src), put, { className: 'mono', ariaLabel: 'Condición' })];
      const set = k => v => { c[k] = v; put(condition.write(c)); };
      return [fieldSelect(c.field, set('field')), select(c.op, OPS, set('op')), input(c.value, set('value'), { placeholder: 'valor', ariaLabel: 'Valor' })];
    }
    function controls(node, repeatsField) {
      if (['else', 'endif', 'endrepeat', 'endformtoggle', 'note', 'endnote'].includes(node.cmd)) return [];
      if (node.cmd === 'if' || node.cmd === 'elseif') return conditionUI(node);
      const args = node.cmd === '=' || node.cmd === 'repeat' ? null : readArgs(node.src);
      const write = () => (node.src = writeArgs(node.cmd, args));
      const setting = (key, label, props) => labeled(label, input(args.set[key] || '', v => { args.set[key] = v; write(); }, props));
      const first = (label, props) => labeled(label, input(args.pos[0] || '', v => { args.pos[0] = v; write(); }, props));
      const choose = (label, options, value, apply) => labeled(label, select(value, options, v => { apply(v); write(); }));
      const nameBox = () => {
        const c = setting('name', 'Nombre del dato');
        const box = c.querySelector('input');
        let old = box.value;
        box.onchange = () => { const next = box.value.trim(); if (old && next && next !== old) renameEverywhere(old, next); old = next; };
        return c;
      };
      switch (node.cmd) {
        case 'formtext': case 'formparagraph': return [nameBox(), setting('default', 'Valor inicial (opcional)'),
          choose('Obligatoria', [['', 'no'], ['sí', 'sí, no deja insertar si está vacía']], args.set.required || '', v => (args.set.required = v)),
          choose('Formato', [['', 'cualquier texto'], ['number', 'número'], ['amount', 'monto (1.250,50)'], ['email', 'email'], ['digits', 'solo números'], ...[4, 8, 11, 16, 22].map(n => [`digits:${n}`, `exactamente ${n} dígitos`])],
            args.set.format || '', v => (args.set.format = v))];
        case 'counter': return [first('Nombre del contador'), setting('start', 'Empieza en', { type: 'number', placeholder: '1' }), setting('pad', 'Ceros adelante (cantidad de cifras)', { type: 'number', placeholder: 'ej.: 4 → 0001' })];
        case 'formmenu': return [nameBox(), labeled('Opciones (una por renglón)', input(args.pos.join('\n'), v => { args.pos = v.split('\n'); write(); }, { rows: Math.max(3, args.pos.length + 1) })),
          choose('Se puede elegir', [['', 'una sola'], ['yes', 'varias']], args.set.multiple || '', v => (args.set.multiple = v))];
        case 'formtoggle': return [nameBox(), choose('Empieza', [['', 'sin marcar'], ['yes', 'marcada']], args.set.default || '', v => (args.set.default = v))];
        case 'formdate': {
          const def = args.set.default || '';
          const days = def.match(/^(?:hoy|today)\(([+-]?\d+)?\)$/i);
          const plus = input(days?.[1]?.replace('+', '') || '', v => { fixed.querySelector('input').value = ''; args.set.default = +v ? `hoy(${Math.trunc(+v)})` : 'hoy()'; write(); }, { type: 'number', placeholder: '0 = hoy' });
          const fixed = labeled('O una fecha fija', input(/^\d{4}-\d\d-\d\d$/.test(def) ? def : '', v => { plus.value = ''; args.set.default = v || 'hoy()'; write(); }, { type: 'date' }));
          return [nameBox(), choose('Formato', FORMATS, args.pos[0] || 'DD/MM/YYYY', v => (args.pos[0] = v)), labeled('Empieza en Hoy() + estos días', plus), fixed];
        }
        case 'time': {
          const m = (args.set.shift || '').match(/^([+-]?)(\d+)([DWMY])$/);
          if (args.set.shift && !m) return [first('Formato'), setting('shift', 'Sumar o restar')];
          const shift = { sign: m?.[1] === '-' ? '-' : '+', n: m?.[2] || '', unit: m?.[3] || 'D' };
          const put = k => v => { shift[k] = v; args.set.shift = shift.n ? shift.sign + shift.n + shift.unit : ''; write(); };
          return [choose('Formato', FORMATS, args.pos[0] || 'DD/MM/YYYY', v => (args.pos[0] = v)),
            labeled('Mover', select(shift.sign, [['+', 'sumar'], ['-', 'restar']], put('sign'))), labeled('Cantidad', input(shift.n, put('n'), { type: 'number', min: 0, placeholder: '0' })),
            labeled('Unidad', select(shift.unit, [['D', 'días'], ['W', 'semanas'], ['M', 'meses'], ['Y', 'años']], put('unit')))];
        }
        case 'site': return [choose('Qué dato', [['title', 'título'], ['url', 'dirección'], ['domain', 'sitio'], ['selection', 'texto seleccionado']], args.pos[0] || 'url', v => (args.pos[0] = v))];
        case 'import': return [choose('Cuál', [['', '(elegir)'], ...snippets().filter(s => s.shortcut).map(s => [s.shortcut, `${s.name} (${s.shortcut})`])], args.pos[0] || '', v => (args.pos[0] = v))];
        case 'key': return [choose('Tecla', [['tab', 'Tab (campo siguiente)'], ['shift-tab', 'Campo anterior'], ['enter', 'Enter']], args.pos[0] || '', v => (args.pos[0] = v))];
        case 'click': return [setting('selector', 'Selector del botón (vacío: el elemento actual)')];
        case 'wait': return [labeled('Segundos', input(parseFloat(args.pos[0]) || 1, v => { args.pos[0] = `${v || 0}s`; write(); }, { type: 'number', min: 0, max: 30, step: 0.5 }))];
        case 'ai': return [first('Qué le pedís', { rows: 2 })];
        case 'error': return [first('Mensaje')];
        case 'cursor': case 'clipboard': return [];
        case 'repeat': {
          const e = exprOf(node.src);
          if (/^\d+$/.test(e)) return [labeled('Veces', input(e, v => (node.src = `{repeat: ${parseInt(v, 10) || 1}}`), { type: 'number', min: 1 }))];
          return [labeled('Repetir', input(e, v => (node.src = `{repeat: ${v}}`), { className: 'mono' }))];
        }
        case '=': {
          const e = exprOf(node.src);
          if (repeatsField) return [labeled('De la pregunta', fieldSelect(unref(e), v => (node.src = `{=${ref(v)}}`)))];
          const c = calc.read(e);
          if (!c) return [labeled('Fórmula', input(e, v => (node.src = `{=${v}}`), { className: 'mono' }))];
          const put = k => v => { c[k] = v; node.src = `{=${calc.write(c)}}`; };
          const operand = (k, label) => labeled(label, input(c[k], put(k), { placeholder: 'número o dato', list: 'atajo-fields' }));
          const round = el('input', { type: 'checkbox', checked: c.round });
          round.oninput = () => put('round')(round.checked);
          return [operand('a', 'Primero'), labeled('Operación', select(c.op, [['+', '+ sumar'], ['-', '− restar'], ['*', '× multiplicar'], ['/', '÷ dividir']], put('op'))), operand('b', 'Segundo'), labeled('2 decimales', round),
            el('datalist', { id: 'atajo-fields' }, ...names().map(n => new Option(n, n)))];
        }
        default: return [input(node.src, v => (node.src = v), { className: 'mono', rows: 2, ariaLabel: 'Código' })];
      }
    }

    return {
      load(src, html) {
        close();
        caret = null;
        canvas.replaceChildren(html ? htmlFragment(src) : fragment(src), document.createElement('br'));
        canvas.classList.toggle('blank', !src);
        pair(chips());
      },
      // Para la barra de formato: vuelve a la selección del texto (el botón tocado se la llevó) y aplica el comando.
      exec(cmd, value) {
        const sel = getSelection();
        if (!(sel.rangeCount && canvas.contains(sel.anchorNode))) {
          canvas.focus();
          if (caret && canvas.contains(caret.startContainer)) { sel.removeAllRanges(); sel.addRange(caret); }
        }
        document.execCommand('styleWithCSS', false, !['insertHTML', 'insertText', 'createLink', 'insertImage'].includes(cmd));
        document.execCommand(cmd, false, value);
        changed();
      },
      filter(query) {
        const q = query.trim().toLowerCase();
        let heading = null, any = false;
        for (const n of palette.children) {
          if (n.tagName === 'H4') { if (heading) heading.hidden = !any; heading = n; any = false; continue; }
          n.hidden = !!q && !n.dataset.find.includes(q);
          any ||= !n.hidden;
        }
        if (heading) heading.hidden = !any;
      },
      changed,
    };
  }
  editor.PALETTE = PALETTE;
  root.blockEditor = editor;
})(globalThis);
