// Motor de plantillas y fórmulas. Sin eval: Manifest V3 lo prohíbe y los snippets importados no son de fiar.
(function (root) {
  const COMMANDS = ['formtext', 'formparagraph', 'formmenu', 'formtoggle', 'endformtoggle', 'formdate', 'time', 'clipboard',
    'cursor', 'if', 'elseif', 'else', 'endif', 'repeat', 'endrepeat', 'import', 'site', 'urlload', 'urlsend', 'ai', 'key',
    'click', 'wait', 'error', 'note', 'endnote', 'run', 'counter'];
  const SETTINGS = /^\s*(name|default|cols|rows|multiple|shift|at|selector|path|method|body|required|format|start|pad)\s*=(?!=)\s*/;

  // ---------- fórmulas ----------
  const FN = {
    upper: s => String(s).toUpperCase(), lower: s => String(s).toLowerCase(),
    proper: s => String(s).toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    trim: s => String(s).trim(), len: s => s.length, substring: (s, a, b) => String(s).substring(a - 1, b),
    replace: (s, a, b) => String(s).split(a).join(b), split: (s, d) => String(s).split(d), join: (l, d = ', ') => l.join(d),
    contains: (s, x) => s.includes(x), startswith: (s, x) => String(s).startsWith(x), endswith: (s, x) => String(s).endsWith(x),
    round: (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d, floor: Math.floor, ceil: Math.ceil, abs: Math.abs,
    min: (...a) => Math.min(...a.flat()), max: (...a) => Math.max(...a.flat()),
    sum: (...a) => a.flat().reduce((t, x) => t + num(x), 0), count: l => l.length, number: x => num(x),
    seq: (a, b) => Array.from({ length: Math.max(0, Math.min(1000, b - a + 1)) }, (_, i) => a + i),
    today: n => todayPlus(n), hoy: n => todayPlus(n),
    random: (a, b) => Math.floor(Math.random() * (b - a + 1)) + a, if: (c, a, b) => (truthy(c) ? a : b),
  };
  const todayPlus = (n = 0) => formatDate(shiftDate(new Date(), `${num(n)}D`), 'DD/MM/YYYY');
  const truthy = v => !(v === false || v === 0 || v === '' || v === 'no' || v == null);
  const num = v => { const n = Number(String(v).trim().replace(',', '.')); if (Number.isNaN(n)) throw Error(`"${v}" no es un número`); return n; };
  const isNum = v => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)));
  const own = (o, k) => (o != null && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);

  const PREC = { or: 1, and: 2, '=': 3, '==': 3, '!=': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '&': 4, '+': 5, '-': 5, '*': 6, '/': 6, mod: 6, '^': 7 };

  // ¿El valor cumple la celda? "*"/vacío, a|b, !=a|b, >=n, <n, n..m o igualdad.
  function matches(cell, value) {
    if (cell === '' || cell === '*') return true;
    if (Array.isArray(value)) return cell.startsWith('!=') ? value.every(v => matches(cell, v)) : value.some(v => matches(cell, v));
    if (cell.startsWith('!=')) return !matches(cell.slice(2).trim(), value);
    const v = String(value ?? '').trim();
    const n = v === '' ? NaN : Number(v.replace(',', '.'));
    return cell.split('|').map(s => s.trim()).some(c => {
      const cmp = c.match(/^(>=|<=|>|<)\s*(-?\d+(?:\.\d+)?)$/);
      if (cmp) return cmp[1] === '>=' ? n >= +cmp[2] : cmp[1] === '<=' ? n <= +cmp[2] : cmp[1] === '>' ? n > +cmp[2] : n < +cmp[2];
      const range = c.match(/^(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)$/);
      if (range) return n >= +range[1] && n <= +range[2];
      return c.toLowerCase() === v.toLowerCase() || (!Number.isNaN(n) && c !== '' && Number(c) === n);
    });
  }
  // Tabla de decisión: columnas "=x" son resultados, el resto condiciones contra la variable del mismo nombre.
  function decide(tables, name, vars, warn) {
    const rows = own(tables, name);
    if (!rows) { warn(`No existe la tabla "${name}"`); return []; }
    const columns = Object.keys(rows[0] || {});
    const conditions = columns.filter(c => !c.startsWith('='));
    for (const c of conditions) if (own(vars, c) === undefined) warn(`La tabla "${name}" usa "${c}" y no hay un campo con ese nombre`);
    return rows.filter(r => conditions.every(c => matches(r[c], own(vars, c))))
      .map(r => Object.fromEntries(columns.filter(c => c.startsWith('=')).map(c => [c.slice(1).trim(), r[c]])));
  }

  function evaluate(src, vars, tables = {}, warn = () => {}) {
    const re = /\s*(?:(\d+(?:\.\d+)?)|"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|`([^`]*)`|([\p{L}_][\p{L}\p{N}_]*)|(==|!=|<=|>=|[-+*/^&=<>(),.\[\]]))/uy;
    const toks = [];
    src = src.trim();
    while (re.lastIndex < src.length) {
      const m = re.exec(src);
      if (!m) throw Error('Fórmula inválida: ' + src);
      if (m[1] !== undefined) toks.push({ v: Number(m[1]) });
      else if (m[2] !== undefined || m[3] !== undefined) toks.push({ v: (m[2] ?? m[3]).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1') });
      else if (m[4] !== undefined) toks.push({ id: m[4] });
      else if (m[5] !== undefined) toks.push(['and', 'or', 'not', 'mod'].includes(m[5]) ? { op: m[5] } : { id: m[5] });
      else toks.push({ op: m[6] });
    }
    let i = 0;
    const peek = () => toks[i] || {};
    const expect = op => { if (toks[i++]?.op !== op) throw Error(`Falta "${op}" en: ${src}`); };
    const list = end => { const out = []; while (peek().op !== end) { out.push(expr(0)); if (peek().op !== ',') break; i++; } expect(end); return out; };
    function lookupFn(t, keyCol, key, retCol) { const r = (tables[t] || []).find(r => String(r[keyCol]) === String(key)); return r ? own(r, retCol) ?? '' : ''; }
    function primary() {
      const t = toks[i++];
      if (!t) throw Error('Fórmula incompleta: ' + src);
      if ('v' in t) return t.v;
      if (t.op === '(') { const v = expr(0); expect(')'); return v; }
      if (t.op === '[') return list(']');
      if (t.op === '-') return -num(expr(6));
      if (t.op === 'not') return !truthy(expr(2));
      if (t.id !== undefined) {
        if (peek().op === '(') {
          i++;
          const args = list(')');
          if (t.id === 'lookup') return lookupFn(...args);
          if (t.id === 'table') return tables[args[0]] || [];
          if (t.id === 'decide_all') return decide(tables, args[0], vars, warn);
          if (t.id === 'decide') {
            const [first] = decide(tables, args[0], vars, warn);
            if (!first) warn(`Ninguna regla de "${args[0]}" cumple con estos datos`);
            return first || {};
          }
          const f = own(FN, t.id);
          if (!f) throw Error('Función desconocida: ' + t.id);
          return f(...args);
        }
        if (t.id === 'yes' || t.id === 'true') return true;
        if (t.id === 'no' || t.id === 'false') return false;
        const v = own(vars, t.id);
        return v === undefined ? '' : v;
      }
      throw Error('No esperaba "' + t.op + '" en: ' + src);
    }
    function expr(min) {
      let a = primary();
      for (;;) {
        const op = peek().op;
        if (op === '.') { i++; a = own(a, toks[i++]?.id) ?? ''; continue; }
        if (op === '[') { i++; const k = expr(0); expect(']'); a = own(a, Array.isArray(a) ? k - 1 : k) ?? ''; continue; }
        const p = own(PREC, op);
        if (!p || p <= min) return a;
        i++;
        const b = expr(p);
        const same = () => (isNum(a) && isNum(b) ? Number(a) === Number(b) : String(a) === String(b));
        const cmp = () => (isNum(a) && isNum(b) ? Number(a) - Number(b) : String(a).localeCompare(String(b)));
        a = op === 'or' ? truthy(a) || truthy(b) : op === 'and' ? truthy(a) && truthy(b)
          : op === '=' || op === '==' ? same() : op === '!=' ? !same()
          : op === '<' ? cmp() < 0 : op === '>' ? cmp() > 0 : op === '<=' ? cmp() <= 0 : op === '>=' ? cmp() >= 0
          : op === '&' ? String(a) + String(b) : op === '+' ? num(a) + num(b) : op === '-' ? num(a) - num(b)
          : op === '*' ? num(a) * num(b) : op === '/' ? num(a) / num(b) : op === 'mod' ? num(a) % num(b) : num(a) ** num(b);
      }
    }
    const result = expr(0);
    if (i < toks.length) throw Error('Sobra texto en la fórmula: ' + src);
    return result;
  }
  const show = v => (v === true ? 'sí' : v === false ? 'no' : Array.isArray(v) ? v.map(show).join(', ')
    : typeof v === 'number' ? String(Math.round(v * 1e10) / 1e10) : String(v));

  // ---------- fechas ----------
  function shiftDate(date, shift) {
    const d = new Date(date);
    for (const [, sign, n, u] of String(shift).matchAll(/([+-]?)\s*(\d+)\s*([YMWDhms])/gi)) {
      const k = (sign === '-' ? -1 : 1) * Number(n);
      const unit = u === 'M' || u === 'm' ? u : u.toUpperCase();
      if (unit === 'Y') d.setFullYear(d.getFullYear() + k);
      else if (unit === 'M') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + k); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
      else if (unit === 'W') d.setDate(d.getDate() + 7 * k);
      else if (unit === 'D') d.setDate(d.getDate() + k);
      else if (unit === 'H') d.setHours(d.getHours() + k);
      else if (unit === 'm') d.setMinutes(d.getMinutes() + k);
      else d.setSeconds(d.getSeconds() + k);
    }
    return d;
  }
  function formatDate(d, fmt) {
    const pad = n => String(n).padStart(2, '0');
    const name = o => new Intl.DateTimeFormat('es', o).format(d);
    const h12 = d.getHours() % 12 || 12;
    const map = { YYYY: () => d.getFullYear(), YY: () => String(d.getFullYear()).slice(-2), MMMM: () => name({ month: 'long' }), MMM: () => name({ month: 'short' }),
      MM: () => pad(d.getMonth() + 1), M: () => d.getMonth() + 1, DD: () => pad(d.getDate()), D: () => d.getDate(), dddd: () => name({ weekday: 'long' }), ddd: () => name({ weekday: 'short' }),
      HH: () => pad(d.getHours()), H: () => d.getHours(), hh: () => pad(h12), h: () => h12, mm: () => pad(d.getMinutes()), ss: () => pad(d.getSeconds()), A: () => (d.getHours() < 12 ? 'AM' : 'PM') };
    return fmt.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|ss|A/g, (t, lit) => (lit !== undefined ? lit : map[t]()));
  }

  // ---------- parser de plantillas ----------
  function closing(s, start) {
    let depth = 0, quoted = false;
    for (let i = start; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '"') quoted = !quoted;
      if (quoted) continue;
      if (s[i] === '{') depth++;
      else if (s[i] === '}' && !--depth) return i;
    }
    return -1;
  }
  function splitArgs(s) {
    const out = [];
    let cur = '', depth = 0, quoted = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\' && ';{}"\\'.includes(s[i + 1])) { cur += s[++i]; continue; }
      if (c === '"') quoted = !quoted;
      if (!quoted && (c === '{' || c === '(' || c === '[')) depth++;
      if (!quoted && (c === '}' || c === ')' || c === ']')) depth--;
      if (c === ';' && !quoted && !depth) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out;
  }
  function tokenize(s) {
    const out = [];
    let text = '', from = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && '{}'.includes(s[i + 1])) { text += s[++i]; continue; }
      if (s[i] === '{') {
        const end = closing(s, i);
        const inner = end > 0 ? s.slice(i + 1, end) : '';
        const m = inner.match(/^(=)([\s\S]*)$|^([a-z]+)(?::([\s\S]*))?$/);
        const cmd = m && (m[1] || m[3]);
        // Llaves que no son comandos (código, JSON) se dejan como texto.
        if (cmd === '=' || COMMANDS.includes(cmd)) {
          if (text) out.push({ text, src: s.slice(from, i) });
          text = '';
          out.push({ cmd, raw: (m[2] ?? m[4] ?? '').trim(), src: s.slice(i, end + 1) });
          i = end;
          from = end + 1;
          continue;
        }
      }
      text += s[i];
    }
    if (text) out.push({ text, src: s.slice(from) });
    return out;
  }
  function parse(src) {
    const tokens = tokenize(src);
    let i = 0;
    function block(ends) {
      const nodes = [];
      while (i < tokens.length) {
        const t = tokens[i];
        if (ends.includes(t.cmd)) return nodes;
        i++;
        if (t.cmd === 'if') {
          const node = { cmd: 'if', branches: [] };
          let cond = t.raw;
          for (;;) {
            node.branches.push({ cond, body: block(['elseif', 'else', 'endif']) });
            const next = tokens[i++];
            if (!next) throw Error('Falta {endif}');
            if (next.cmd === 'endif') break;
            cond = next.cmd === 'else' ? null : next.raw;
          }
          nodes.push(node);
        } else if (t.cmd === 'repeat' || t.cmd === 'note' || (t.cmd === 'formtoggle' && hasEnd(i))) {
          const end = 'end' + t.cmd;
          const body = block([end]);
          if (tokens[i++]?.cmd !== end) throw Error(`Falta {${end}}`);
          nodes.push({ ...t, body });
        } else nodes.push(t);
      }
      return nodes;
    }
    function hasEnd(from) {
      for (let j = from; j < tokens.length; j++) {
        if (tokens[j].cmd === 'endformtoggle') return true;
        if (tokens[j].cmd === 'formtoggle') return false;
      }
      return false;
    }
    const tree = block([]);
    return tree;
  }

  // ---------- render ----------
  // env: { values, tables, snippets, clipboard, site(what, selector), fetch(req), ai(prompt), final, html }
  // html: el snippet es HTML; lo que producen los comandos (respuestas, fórmulas, portapapeles, web) se escapa.
  async function render(src, env) {
    const vars = Object.create(null);
    let fields, parts, warnings, prevNames = null;
    const warn = w => { if (!warnings.includes(w)) warnings.push(w); };
    const counters = {};
    const ev = s => evaluate(s, vars, env.tables, warn);
    // Segunda pasada: permite usar en una fórmula un campo definido más abajo.
    for (let pass = 0; pass < 3; pass++) {
      fields = []; parts = []; warnings = [];
      await walk(parse(src), 0);
      const names = fields.map(f => f.name).join('|');
      if (names === prevNames || !names) break;
      prevNames = names;
    }
    if (env.html) for (const p of parts) if (p.type === 'text' && !p.raw) p.v = escapeHtml(String(p.v));
    return { parts, fields, warnings, counters };

    function text(v) { parts.push({ type: 'text', v }); }
    async function sub(s) {
      if (!s.includes('{')) return s;
      const saved = parts;
      parts = [];
      await walk(parse(s), 1);
      const out = parts.map(p => p.v || '').join('');
      parts = saved;
      return out;
    }
    async function args(raw) {
      const pos = [], set = {};
      for (const a of raw === '' ? [] : splitArgs(raw)) {
        const m = a.match(SETTINGS);
        if (m) set[m[1]] = await sub(a.slice(m[0].length).trim());
        else pos.push(await sub(a.trim()));
      }
      return { pos, set };
    }
    function field(type, set, extra) {
      const name = set.name || `campo ${fields.length + 1}`;
      let f = fields.find(x => x.name === name);
      if (!f) fields.push((f = { name, type, ...extra }));
      const given = own(env.values, name);
      const value = given !== undefined ? given : f.def;
      vars[name] = value;
      const problem = checkField(name, value, set);
      if (problem) warn(problem); // un aviso no deja insertar
      if (env.inline) parts.push({ type: 'field', name });
      return value;
    }
    // El valor de un campo: en la vista interactiva ya lo muestra el propio campo.
    function filled(v) { if (!env.inline) text(v); }
    function toDate(v) {
      const m = String(v).match(/^(\d{4})-(\d\d)-(\d\d)$/);
      const local = String(v).match(/^(\d\d?)\/(\d\d?)\/(\d{4})$/); // día/mes/año, como devuelve hoy()
      const d = m ? new Date(+m[1], m[2] - 1, +m[3]) : local ? new Date(+local[3], local[2] - 1, +local[1]) : new Date(v);
      if (Number.isNaN(+d)) throw Error('Fecha inválida: ' + v);
      return d;
    }
    async function walk(nodes, depth) {
      if (depth > 10) throw Error('Demasiados {import} anidados (¿ciclo?)');
      for (const n of nodes) {
        if (n.text !== undefined) { parts.push({ type: 'text', v: n.text, raw: true }); continue; }
        if (n.cmd === 'if') {
          const b = n.branches.find(b => b.cond === null || truthy(ev(b.cond)));
          if (b) await walk(b.body, depth);
          continue;
        }
        if (n.cmd === '=') {
          try {
            const v = show(ev(n.raw));
            if (env.inline) parts.push({ type: 'text', v, formula: true }); else text(v);
          } catch (e) {
            if (!env.inline) throw e;
            parts.push({ type: 'error', v: e.message });
            warn(e.message);
          }
          continue;
        }
        if (n.cmd === 'note') continue;
        if (n.cmd === 'run') {
          const m = n.raw.match(/^([\p{L}_][\p{L}\p{N}_]*)\s*=([\s\S]+)$/u);
          if (!m) throw Error('Usá {run: variable = fórmula}');
          vars[m[1]] = ev(m[2]);
          continue;
        }
        if (n.cmd === 'repeat') {
          const loop = n.raw.match(/^for\s+(\S+)\s+in\s+([\s\S]+)$/);
          let items = ev(loop ? loop[2] : n.raw);
          if (!loop) items = FN.seq(1, num(items));
          if (!Array.isArray(items)) throw Error('{repeat} necesita una lista o un número');
          for (const item of items.slice(0, 1000)) { if (loop) vars[loop[1]] = item; await walk(n.body, depth); }
          continue;
        }
        const { pos, set } = await args(n.raw);
        const first = pos[0] || '';
        switch (n.cmd) {
          case 'formtext': filled(field('text', set, { def: set.default || '' })); break;
          case 'formparagraph': filled(field('paragraph', set, { def: set.default || '' })); break;
          case 'formmenu': {
            const options = pos.filter(Boolean);
            const def = set.default || options[0] || '';
            if (set.default && !options.includes(set.default)) options.unshift(set.default);
            const multiple = set.multiple === 'yes';
            filled(show(field('menu', set, { options, multiple, def: multiple ? (set.default ? [def] : []) : def })));
            break;
          }
          case 'formdate': {
            const def = (set.default || '').trim();
            const today = def.match(/^(?:hoy|today)\s*\(\s*([+-]?\d+)?\s*\)$/i);
            const start = !def ? new Date() : today ? shiftDate(new Date(), `${+(today[1] || 0)}D`) : toDate(def);
            const v = field('date', set, { def: formatDate(start, 'YYYY-MM-DD') });
            if (v) filled(formatDate(toDate(v), first || 'DD/MM/YYYY'));
            break;
          }
          case 'formtoggle': {
            const on = field('toggle', set, { def: set.default === 'yes', label: set.name || first, body: !!n.body });
            if (n.body) { if (on) await walk(n.body, depth); } else if (on) text(first);
            break;
          }
          case 'time': {
            let d = set.at ? toDate(set.at) : new Date();
            if (set.shift) d = shiftDate(d, set.shift);
            text(formatDate(d, first || 'DD/MM/YYYY'));
            break;
          }
          case 'clipboard': text(env.clipboard || ''); break;
          // Número que sube cada vez que el snippet se inserta de verdad (quien inserta guarda out.counters).
          case 'counter': {
            const name = first || 'contador', last = own(env.counters || {}, name);
            const v = counters[name] ?? (last !== undefined ? Number(last) + 1 : Number(set.start ?? 1) || 1);
            counters[name] = v;
            text(set.pad ? String(v).padStart(Math.min(20, +set.pad || 0), '0') : String(v));
            break;
          }
          case 'cursor': parts.push({ type: 'cursor' }); break;
          case 'import': {
            const s = (env.snippets || []).find(s => s.shortcut === first);
            if (!s) throw Error('No existe el snippet ' + first);
            await walk(parse(s.body), depth + 1);
            break;
          }
          case 'error': warn(first || 'Revisá los datos'); if (env.inline) parts.push({ type: 'error', v: first || 'Revisá los datos' }); break;
          case 'site': text(env.site ? env.site(first || 'url', set.selector) : `[${first || 'url'} de la página]`); break;
          case 'urlload': {
            let data = await env.fetch({ url: first, method: 'GET' });
            if (set.path) {
              data = JSON.parse(data);
              for (const k of set.path.split('.')) data = own(data, k) ?? '';
            }
            if (set.name) vars[set.name] = data; else text(typeof data === 'object' ? JSON.stringify(data) : String(data));
            break;
          }
          case 'urlsend': parts.push({ type: 'send', req: { url: first, method: set.method || 'POST', body: set.body } }); break;
          case 'ai': text(env.final ? await env.ai(pos.join('; ')) : '[respuesta de IA al insertar]'); break;
          case 'key': parts.push({ type: 'key', v: first }); break;
          case 'click': parts.push({ type: 'click', selector: set.selector || first }); break;
          case 'wait': parts.push({ type: 'wait', ms: Math.min(30, shiftSeconds(first)) * 1000 }); break;
        }
      }
    }
    function shiftSeconds(s) { const m = s.match(/^\+?\s*([\d.]+)\s*(s|m)?$/); if (!m) throw Error('Usá {wait: 2s}'); return +m[1] * (m[2] === 'm' ? 60 : 1); }
  }

  function parseTables(raw) {
    return Object.fromEntries(Object.entries(raw).map(([name, csv]) => {
      const [head = [], ...rows] = csvRows(csv);
      return [name, rows.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])))];
    }));
  }
  function csvRows(s) {
    const rows = [[]];
    let cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (c === '"') q = true;
      else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell);
    return rows.filter(r => r.some(Boolean));
  }

  // Lo que se está escribiendo de un atajo que empieza con un símbolo (/, ;, #…), para sugerir.
  // Los atajos que empiezan con letra o número no sugieren: si no, cualquier palabra abriría la lista.
  // Los que empiezan con letra o número (osee) sugieren desde 2 caracteres y solo si algún atajo empieza así:
  // si no, cualquier palabra abriría la lista.
  const suggestToken = (before, shortcuts) => {
    const marks = new Set(shortcuts.map(s => s[0]).filter(c => c && !/[\p{L}\p{N}]/u.test(c)));
    const word = before.match(/(?:^|\s)(\S+)$/)?.[1];
    if (!word) return '';
    if (marks.has(word[0])) return word;
    const w = word.toLowerCase();
    return word.length >= 2 && shortcuts.some(s => s.length > word.length && s.toLowerCase().startsWith(w)) ? word : '';
  };
  // Carpetas por sitio: el dominio coincide si es el mismo o un subdominio.
  const siteMatches = (host, sites = []) => !!host && sites.some(s => host === s || host.endsWith('.' + s));

  // Validación de campos: required=sí y format=number|amount|email|digits|digits:N.
  const FIELD_FORMATS = {
    number: [/^-?\d+([.,]\d+)?$/, 'un número'],
    amount: [/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$|^-?\d+(\.\d{1,2})?$/, 'un monto (ej.: 1.250,50)'],
    email: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'un email'],
    digits: [/^\d+$/, 'solo números'],
  };
  const FORMAT_ALIAS = { numero: 'number', 'número': 'number', monto: 'amount', digitos: 'digits', 'dígitos': 'digits' };
  function checkField(name, value, set) {
    const v = (Array.isArray(value) ? value.join('') : value === false ? '' : String(value ?? '')).trim();
    if (!v) return set.required && !/^(no|false|0)$/i.test(set.required) ? `Completá "${name}"` : '';
    const f = String(set.format || '').trim().toLowerCase();
    if (!f) return '';
    const n = f.match(/^(\D+):(\d+)$/);
    if (n && (FORMAT_ALIAS[n[1]] || n[1]) === 'digits') return new RegExp(`^\\d{${n[2]}}$`).test(v) ? '' : `"${name}" tiene que tener ${n[2]} dígitos`;
    const rule = FIELD_FORMATS[FORMAT_ALIAS[f] || f];
    if (!rule) return `Formato desconocido en "${name}": ${set.format}`;
    return rule[0].test(v) ? '' : `"${name}" tiene que ser ${rule[1]}`;
  }

  // Tema elegido a mano: se reescriben las reglas @media(prefers-color-scheme:dark) de una hoja de estilos.
  const themed = new WeakMap();
  const applyTheme = (sheet, theme) => {
    for (const r of sheet?.cssRules || []) {
      if (!r.media) continue;
      if (!themed.has(r)) { if (!r.media.mediaText.includes('prefers-color-scheme')) continue; themed.set(r, r.media.mediaText); }
      r.media.mediaText = theme === 'dark' ? 'all' : theme === 'light' ? 'not all' : themed.get(r);
    }
  };

  const toCsv = rows => rows.map(r => r.map(c => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');

  // Carpetas en el orden elegido; las nuevas van al final, alfabéticamente.
  function folderList(snippets, order = []) {
    const names = [...new Set(snippets.map(s => s.folder || ''))];
    const rank = n => (order.indexOf(n) + 1 || Infinity);
    return names.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }
  function moveFolder(list, name, target, after) {
    if (name === target) return list;
    const out = list.filter(n => n !== name);
    out.splice(out.indexOf(target) + (after ? 1 : 0), 0, name);
    return out;
  }

  // Markdown mínimo para texto enriquecido. Se escapa todo primero: nada de HTML crudo.
  function toHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, '<img src="$2" alt="$1">')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s.,;:!?)])/g, '$1<i>$2</i>')
      .replace(/\n/g, '<br>');
  }

  const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Texto plano de un snippet HTML, para campos que no aceptan formato.
  const htmlToPlain = s => s.replace(/\r?\n/g, '').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|blockquote|pre)>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\t\n/g, '\n').replace(/\n+$/, '');
  // rich: false (texto), true (formato viejo, tipo markdown) o 'html'.
  const asHtml = (s, rich) => (rich === 'html' ? s : toHtml(s));
  const asPlain = (s, rich) => (rich === 'html' ? htmlToPlain(s) : rich ? toPlain(s) : s);

  const toPlain = s => s.replace(/!?\[([^\]]*)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s.,;:!?)])/g, '$1$2');

  // Dominios a los que un snippet puede mandar datos; se muestran al importar.
  const networkUses = body => [...body.matchAll(/\{(urlload|urlsend|ai)\s*:\s*([^;}]*)/g)].map(m => (m[1] === 'ai' ? 'IA' : m[2].trim()));

  // Email de un snippet: cuerpo, Para, CC y Asunto se procesan juntos para compartir los campos. Devuelve las partes de cada uno.
  const EMAIL_KEYS = ['body', 'to', 'cc', 'subject'], SEP = '\u001f';
  const isEmail = s => !!(s.to || s.cc || s.subject);
  async function renderEmail(s, env) {
    const sources = EMAIL_KEYS.map(k => s[k] || '');
    sources.forEach(src => parse(src)); // por separado: un bloque no puede abrir en uno y cerrar en otro
    const out = await render(sources.join(SEP), { ...env, html: false });
    const groups = [[]];
    for (const p of out.parts) {
      if (!p.raw) { groups.at(-1).push(p); continue; }
      p.v.split(SEP).forEach((v, i) => { if (i) groups.push([]); if (v) groups.at(-1).push({ ...p, v }); });
    }
    // Con formato HTML, lo que se completó es texto y se escapa; solo en el cuerpo.
    if (s.rich === 'html') for (const p of groups[0]) if (p.type === 'text' && !p.raw) p.v = escapeHtml(String(p.v));
    return { ...out, parts: Object.fromEntries(EMAIL_KEYS.map((k, i) => [k, groups[i] || []])) };
  }
  // Textos finales de cada campo; rechaza direcciones mal escritas.
  function emailFields(s, parts) {
    const text = k => parts[k].filter(p => p.type === 'text').map(p => p.v).join('');
    const people = (k, label) => {
      const list = text(k).split(/[,;\n]/).map(v => v.trim()).filter(Boolean);
      const bad = list.find(v => !/^([^<>@]*<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/.test(v));
      if (bad) throw Error(`${label}: "${bad}" no es un email`);
      return list.join(', ');
    };
    return { to: people('to', 'Para'), cc: people('cc', 'CC'), su: text('subject').replace(/\s+/g, ' ').trim(), body: asPlain(text('body'), s.rich) };
  }
  function gmailUrl(s, parts) {
    const url = 'https://mail.google.com/mail/?view=cm&fs=1' + Object.entries(emailFields(s, parts)).filter(([, v]) => v).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('');
    // shortcut: tope prudente para la dirección, no medido en Gmail; pasar a la API de Gmail si hacen falta emails más largos.
    if (url.length > 8000) throw Error('El email es muy largo para abrirlo así. Insertá el snippet con su atajo dentro del email.');
    return url;
  }

  const api = { renderEmail, emailFields, gmailUrl, isEmail, render, evaluate, parse, formatDate, shiftDate, toHtml, toPlain, escapeHtml, htmlToPlain, asHtml, asPlain, networkUses, parseTables, csvRows, toCsv, suggestToken, siteMatches, checkField, applyTheme, matches, closing, folderList, moveFolder, tokenize, splitArgs };
  if (typeof module !== 'undefined') module.exports = api; else root.Atajo = api;
})(globalThis);
