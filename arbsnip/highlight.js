// Colorea la sintaxis de un snippet. Devuelve HTML con exactamente los mismos caracteres (va detrás del textarea).
(function (root) {
  const engine = typeof module !== 'undefined' ? require('./engine.js') : root.Atajo;
  const KINDS = {
    form: 'formtext formparagraph formmenu formtoggle endformtoggle formdate',
    logic: '= if elseif else endif repeat endrepeat run error',
    data: 'time clipboard cursor import site note endnote counter',
    web: 'urlload urlsend ai',
    auto: 'key click wait',
  };
  const kind = cmd => Object.keys(KINDS).find(k => KINDS[k].split(' ').includes(cmd));
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (cls, s) => `<span class="hl-${cls}">${esc(s)}</span>`;
  const EXPR = ['=', 'if', 'elseif', 'run', 'repeat'];

  // Dentro de un comando: comandos anidados, ajustes, y en fórmulas también textos, números y funciones.
  function inside(s, isExpr) {
    const re = /(\{)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?<=^|;)\s*(?:name|default|cols|rows|multiple|shift|at|selector|path|method|body)(?=\s*=(?!=)))|([\p{L}_][\p{L}\p{N}_]*(?=\())|(\b(?:and|or|not|mod|for|in)\b)|((?<![\p{L}\p{N}_])\d+(?:\.\d+)?)/gu;
    let out = '', done = 0, m;
    while ((m = re.exec(s))) {
      let html;
      if (m[1]) {
        const end = engine.closing(s, m.index);
        if (end < 0) continue;
        html = highlight(s.slice(m.index, end + 1));
        re.lastIndex = end + 1;
      } else if (m[3]) html = span('set', m[3]);
      else if (!isExpr) continue;
      else html = span(m[2] ? 'str' : m[4] ? 'fn' : m[5] ? 'kw' : 'num', m[0]);
      out += esc(s.slice(done, m.index)) + html;
      done = re.lastIndex;
    }
    return out + esc(s.slice(done));
  }

  function highlight(src) {
    let out = '';
    for (let i = 0; i < src.length; i++) {
      if (src[i] === '\\' && '{}'.includes(src[i + 1])) { out += src[i] + src[++i]; continue; }
      if (src[i] === '{') {
        const end = engine.closing(src, i);
        const m = end > 0 && src.slice(i + 1, end).match(/^(=|[a-z]+)(?=$|:|(?<==)[\s\S])/);
        const k = m && kind(m[1]);
        if (k) {
          const rest = src.slice(i + 1 + m[1].length, end);
          out += span(k, '{' + m[1]) + inside(rest, EXPR.includes(m[1])) + span(k, '}');
          i = end;
          continue;
        }
      }
      out += esc(src[i]);
    }
    return out;
  }
  if (typeof module !== 'undefined') module.exports = highlight; else root.highlight = highlight;
})(globalThis);
