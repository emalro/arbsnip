// Vista interactiva: el texto del snippet con sus campos adentro. La usan el formulario y la vista previa.
(function (root) {
  const CSS = `
    .fv{white-space:pre-wrap;overflow-wrap:anywhere;line-height:2.2}
    .fv input:not([type=checkbox]),.fv select,.fv textarea{display:inline-block;width:auto;max-width:100%;margin:0 2px;padding:1px 7px;font:inherit;line-height:1.5;color:inherit;background:#6366f118;border:1.5px solid #6366f166;border-radius:7px;vertical-align:baseline}
    .fv select{background-color:Canvas;color:CanvasText} .fv textarea{display:block;width:100%}
    .fv input[type=checkbox]{width:16px;height:16px;margin:0 4px 0 2px;vertical-align:-3px;accent-color:#6366f1}
    .fv-toggle small{opacity:.6;margin-right:4px}
    .fv-result{background:#10b98126;border-bottom:2px solid #10b981;border-radius:3px}
    .fv-error{color:#e11d48;background:#e11d4818;border-radius:4px;padding:0 4px}
    .fv-chip{opacity:.6;font-size:.85em}`;

  function formView(box, values, onChange) {
    const controls = new Map();
    box.classList.add('fv');

    function create(f) {
      const input = document.createElement(f.type === 'menu' ? 'select' : f.type === 'paragraph' ? 'textarea' : 'input');
      if (f.type === 'toggle') input.type = 'checkbox';
      else if (f.type === 'date') input.type = 'date';
      else if (f.type === 'text') input.type = 'text';
      if (f.type === 'paragraph') input.rows = 3;
      input.setAttribute('aria-label', f.label || f.name);
      input.title = f.name;
      input.placeholder = f.name;
      input.addEventListener('input', () => {
        values[f.name] = f.type === 'toggle' ? input.checked : input.multiple ? [...input.selectedOptions].map(o => o.value) : input.value;
        onChange();
      });
      let node = input;
      if (f.type === 'toggle') {
        node = document.createElement('label');
        node.className = 'fv-toggle';
        node.append(input);
        if (f.body) node.append(Object.assign(document.createElement('small'), { textContent: f.label }));
      }
      return { node, input, type: f.type, options: null };
    }
    function sync(c, f) {
      const value = values[f.name] !== undefined ? values[f.name] : f.def;
      if (f.type === 'menu' && c.options !== JSON.stringify(f.options)) {
        c.options = JSON.stringify(f.options);
        c.input.multiple = f.multiple;
        if (f.multiple) c.input.size = Math.min(4, f.options.length);
        c.input.replaceChildren(...f.options.map(o => new Option(o, o)));
      }
      if (f.type === 'menu') for (const o of c.input.options) o.selected = [].concat(value).includes(o.value);
      else if (f.type === 'toggle') c.input.checked = !!value;
      else if (c.input.getRootNode().activeElement !== c.input) c.input.value = value; // no pisar lo que se está escribiendo
      if (f.type === 'text') c.input.size = Math.max(6, Math.min(40, String(c.input.value || f.name).length + 1));
    }
    const span = (cls, text) => Object.assign(document.createElement('span'), { className: cls, textContent: text });

    // rich: función que convierte el markdown a HTML (ya escapado). chips: mostrar cursor, teclas, etc.
    return function draw(out, { rich, chips } = {}) {
      const seen = {}, nodes = [];
      for (const p of out.parts) {
        if (p.type === 'text') {
          const s = span(p.formula ? 'fv-result' : '', p.v);
          if (rich) s.innerHTML = rich(p.v);
          nodes.push(s);
        } else if (p.type === 'field') {
          const f = out.fields.find(f => f.name === p.name);
          const key = `${f.type}:${f.name}#${(seen[f.name] = (seen[f.name] || 0) + 1)}`;
          if (!controls.has(key)) controls.set(key, create(f));
          nodes.push(controls.get(key).node);
          sync(controls.get(key), f);
        } else if (p.type === 'error') nodes.push(span('fv-error', '⚠ ' + p.v));
        else if (chips) nodes.push(span('fv-chip', p.type === 'cursor' ? '|' : p.type === 'send' ? '[envío web]' : p.type === 'wait' ? `[esperar ${p.ms / 1000}s]` : p.type === 'key' ? `[tecla ${p.v}]` : p.type === 'click' ? `[clic en ${p.v || p.selector || '?'}]` : `[${p.type}]`));
      }
      // Primero se quita lo viejo, así los campos reutilizados no se mueven y no pierden el foco.
      for (const child of [...box.childNodes]) if (!nodes.includes(child)) child.remove();
      let ref = box.firstChild;
      for (const n of nodes) if (n === ref) ref = ref.nextSibling; else box.insertBefore(n, ref);
    };
  }
  formView.CSS = CSS;
  root.formView = formView;
})(globalThis);
