// node test.js
const assert = require('assert');
const A = require('./engine.js');
const run = async (body, env = {}) => (await A.render(body, { values: {}, ...env })).parts.filter(p => p.type === 'text').map(p => p.v).join('');
(async () => {
  assert.equal(A.evaluate('1 + 2 * 3 ^ 2', {}), 19);
  assert.equal(A.evaluate('upper("a") & "b"', {}), 'Ab');
  assert.throws(() => A.evaluate('constructor("x")', {}));
  assert.equal(A.evaluate('x.constructor', { x: {} }), '');
  assert.equal(await run('{=a*2} {formtext: name=a; default=4}'), '8 4');
  assert.equal(await run('{formmenu: name=m; x; y}{if: m="y"}SI{else}NO{endif}', { values: { m: 'y' } }), 'ySI');
  assert.equal(await run('{formtoggle: name=t}oculto{endformtoggle}ok'), 'ok');
  assert.equal(await run('{repeat: for c in table("c")}{=c.n};{endrepeat}', { tables: { c: [{ n: 'a' }, { n: 'b' }] } }), 'a;b;');
  assert.equal(await run('{import: /a}!', { snippets: [{ shortcut: '/a', body: 'hola' }] }), 'hola!');
  await assert.rejects(run('{import: /a}', { snippets: [{ shortcut: '/a', body: '{import: /a}' }] }));
  assert.equal(await run('function f() { return 1 } \\{cursor}'), 'function f() { return 1 } {cursor}');
  assert.equal(await run('{urlload: https://x/{=1+1}; path=a.b}', { fetch: async r => (assert.equal(r.url, 'https://x/2'), '{"a":{"b":7}}') }), '7');
  assert.equal(A.formatDate(A.shiftDate(new Date(2026, 0, 31), '+1M'), 'DD/MM/YYYY'), '28/02/2026');
  assert.equal(A.toHtml('<img onerror=x> **a**'), '&lt;img onerror=x&gt; <b>a</b>');
  assert.deepEqual(A.parseTables({ t: 'a,b\n"x,y",2' }), { t: [{ a: 'x,y', b: '2' }] });
  assert.equal(A.toPlain('**a** [b](https://c.d)'), 'a b (https://c.d)');
  const t = A.parseTables({ envios: 'pais,monto,=costo\nAR,>=50000,0\nAR,<50000,4500\nUY|CL,*,9000\n!=AR|BR,10..20,1', p: 'monto,=x\n>10,a\n>20,b' });
  const ship = async (pais, monto) => A.render('{formtext: name=pais}|{formtext: name=monto}|{run: r = decide("envios")}{=r.costo}', { values: { pais, monto }, tables: t });
  const cost = async (p, m) => (await ship(p, m)).parts.at(-1).v;
  assert.equal(await cost('ar', '50000'), '0');
  assert.equal(await cost('AR', '10'), '4500');
  assert.equal(await cost('CL', ''), '9000');
  assert.equal(await cost('PE', '15'), '1');
  assert.equal((await ship('BR', '15')).warnings.length, 1);
  assert.equal((await ship('AR', '')).warnings.length, 1);
  assert.equal(await run('{repeat: for r in decide_all("p")}{=r.x}{endrepeat}{formtext: name=monto; default=30}', { tables: t }), 'ab30');
  assert.equal(await run('{=count(decide_all("p"))}{run: monto = 1}', { tables: t }), '0');
  const H = require('./highlight.js');
  const plain = h => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const src of ['a <b> & {=upper("x") & 2}', '{if: a > 1}{formtext: name=x; default={=1}}{endif} \\{no} {sin cerrar', ...require('./help.js').map(h => h.code)]) assert.equal(plain(H(src)), src);
  assert.ok(H('{formtext}').includes('hl-form'));
  const sn = ['b', 'a', '', 'c'].map(folder => ({ folder }));
  assert.deepEqual(A.folderList(sn, ['c', 'b']), ['c', 'b', '', 'a']);
  assert.deepEqual(A.moveFolder(['a', 'b', 'c'], 'a', 'c', true), ['b', 'c', 'a']);
  assert.deepEqual(A.moveFolder(['a', 'b', 'c'], 'c', 'a', false), ['c', 'a', 'b']);
  const ui = await A.render('{formtext: name=a; default=2}x{=a*3}{=upper(}{if: a > 1}{error: mucho}{endif}', { values: {}, inline: true });
  assert.deepEqual(ui.parts.map(p => p.type), ['field', 'text', 'text', 'error', 'error']);
  assert.equal(ui.parts[2].v, '6');
  assert.equal(ui.warnings.length, 2);
  const B = require('./blocks.js');
  const samples = ['Hola {formtext: name=a; default={time: DD}}, \\{x\\}{if: a = "x"}1{elseif: a>2}2{else}3{endif}{formtoggle: name=t}o{endformtoggle}{repeat: 2}{note}n{endnote}{endrepeat}{formtoggle: name=u}', ...require('./help.js').map(h => h.code)];
  for (const src of samples) assert.equal(B.serialize(B.parse(src)), src); // abrir en bloques no cambia nada
  assert.deepEqual(B.readArgs(B.writeArgs('formtext', { pos: [], set: { name: 'n', default: 'a; "b" {c}' } })).set, { name: 'n', default: 'a; "b" {c}' });
  assert.equal(await run(B.writeArgs('formtext', { pos: [], set: { name: 'n', default: 'a; "b" {c} {=1+1}' } })), 'a; "b" {c} 2');
  assert.equal(B.condition.write(B.condition.read('contains(a, "x\\"y")')), 'contains(a, "x\\"y")');
  assert.deepEqual(B.calc.read('round(`mi precio` * 1.21, 2)'), { a: 'mi precio', op: '*', b: '1.21', round: true });
  assert.equal(B.calc.read('a + b + c'), null);
  const tree = B.parse('{formtext: name=a}{=a * 2}{if: a = "a"}{=upper(a)}{endif}{=x.a}');
  B.rename(tree, 'a', 'mi dato');
  assert.equal(B.serialize(tree), '{formtext: name=a}{=`mi dato` * 2}{if: `mi dato` = "a"}{=upper(`mi dato`)}{endif}{=x.a}');
  // cada ejemplo de la guía tiene que ejecutarse
  for (const h of require('./help.js')) await run(h.code, { tables: t, snippets: [{ shortcut: '/hola', body: 'hola' }], fetch: async () => '{"valor":1}' });
  for (const csv of ['a,"b,c"\n"di ""x""",\n1,2', 'x']) assert.equal(A.toCsv(A.csvRows(csv)), csv); // la grilla no cambia el CSV
  const sc = ['/hola', ';firma', 'xx'];
  assert.equal(A.suggestToken('hola ;fi', sc), ';fi');
  assert.equal(A.suggestToken('/h', sc), '/h');
  assert.equal(A.suggestToken('casa x', sc), ''); // los atajos con letra no abren sugerencias
  assert.equal(A.suggestToken('a#b', sc), '');
  // Snippets HTML: el texto del snippet queda tal cual y lo que producen los comandos se escapa.
  const h = await A.render('<b>Hola</b> {formtext: name=n; default=<i>x</i>} {=upper("<a>")}', { values: {}, final: true, html: true });
  assert.equal(h.parts.map(p => p.v).join(''), '<b>Hola</b> &lt;i&gt;x&lt;/i&gt; &lt;A&gt;');
  assert.equal(A.htmlToPlain('<p>Hola <b>Ana</b></p><ul><li>uno</li><li>dos</li></ul>a&amp;b<br>c'), 'Hola Ana\n• uno\n• dos\na&b\nc');
  assert.equal(A.asPlain('**x**', true), 'x');
  assert.equal(A.asPlain('<b>x</b>', 'html'), 'x');
  assert.equal(A.suggestToken('hola os', ['osee', 'oLink']), 'os');
  assert.equal(A.suggestToken('hola ol', ['osee', 'oLink']), 'ol'); // sin importar mayúsculas
  assert.equal(A.suggestToken('hola o', ['osee']), ''); // una letra sola no
  assert.equal(A.suggestToken('hola casa', ['osee']), ''); // palabra común
  assert.equal(A.suggestToken('osee', ['osee']), ''); // ya está completo: se expande
  assert.ok(A.siteMatches('crm.empresa.com', ['empresa.com']) && !A.siteMatches('otraempresa.com', ['empresa.com']));
  // Validación
  const need = async (body, values) => (await A.render(body, { values, final: true })).warnings;
  assert.deepEqual(await need('{formtext: name=cbu; required=sí; format=digits:22}', {}), ['Completá "cbu"']);
  assert.deepEqual(await need('{formtext: name=cbu; required=sí; format=digits:22}', { cbu: '123' }), ['"cbu" tiene que tener 22 dígitos']);
  assert.deepEqual(await need('{formtext: name=cbu; format=digits:22}', { cbu: '1234567890123456789012' }), []);
  assert.deepEqual(await need('{formtext: name=m; format=monto}', { m: '1.250,50' }), []);
  assert.deepEqual(await need('{formtext: name=m; format=amount}', { m: '12,345' }), ['"m" tiene que ser un monto (ej.: 1.250,50)']);
  assert.deepEqual(await need('{formtext: name=e; format=email}', { e: 'a@b' }), ['"e" tiene que ser un email']);
  assert.deepEqual(await need('{formtext: name=x; required=no}', {}), []);
  // Contador
  let c = await A.render('Caso {counter: casos; pad=4} / {counter: casos}', { values: {}, final: true });
  assert.equal(c.parts.map(p => p.v).join(''), 'Caso 0001 / 1');
  assert.deepEqual(c.counters, { casos: 1 });
  c = await A.render('{counter: casos}', { values: {}, final: true, counters: { casos: 41 } });
  assert.equal(c.parts.map(p => p.v).join(''), '42');
  c = await A.render('{counter: n; start=100}', { values: {}, final: true });
  assert.equal(c.parts.map(p => p.v).join(''), '100');
  console.log('OK');
})();

// Plantillas de email: sin datos piden lo obligatorio; completas, no avisan nada ni chocan entre sí.
(async () => {
  const emails = require('./emails.js');
  const values = { nombre: 'Ana', empresa: 'Acme', motivo: 'tu compra', tema: 'la propuesta', monto: '1.250,50', factura: 'A-1' };
  for (const e of emails) {
    assert.ok((await A.render(e.body, { values: {}, final: true })).warnings.includes('Completá "nombre"'), e.shortcut);
    assert.deepEqual((await A.render(e.body, { values, final: true })).warnings, [], e.shortcut);
    const text = await run(e.body, { values, final: true });
    assert.ok(text.startsWith('Hola Ana:') && !/[{}\[\]]|undefined|NaN/.test(text), text);
    assert.ok(!emails.some(o => o !== e && o.shortcut.startsWith(e.shortcut)), e.shortcut);
  }
  const mail = async (s, v = {}) => { const out = await A.renderEmail(s, { values: v, final: true }); return new URL(A.gmailUrl(s, out.parts)).searchParams; };
  for (const e of emails) assert.ok((await mail(e, values)).get('su') && (await mail(e, values)).get('body').startsWith('Hola Ana:'), e.shortcut);
  // Comparte campos con el cuerpo, acepta ; y nombres, y escapa lo que se completa.
  let m = await mail({ to: 'Ana <ana+x@a.com>; {=otro}', cc: 'c@a.com', subject: 'R&D {=n}', rich: 'html', body: '<b>Hola</b> {formtext: name=n}<br>{formtext: name=otro}' }, { n: '<b>&1', otro: 'b@a.com' });
  assert.deepEqual([...m.entries()].slice(2), [['to', 'Ana <ana+x@a.com>, b@a.com'], ['cc', 'c@a.com'], ['su', 'R&D <b>&1'], ['body', 'Hola <b>&1\nb@a.com']]);
  await assert.rejects(mail({ to: 'ana', body: 'x' }), /no es un email/);
  await assert.rejects(mail({ to: 'a@a.com', body: 'x'.repeat(9000) }), /muy largo/);
  await assert.rejects(mail({ to: '{if: 1}a@a.com', body: 'x{endif}' }));
  console.log('emails OK');
})().catch(err => { console.error(err); process.exit(1); });

// hoy() en fórmulas y en campos de fecha
(async () => {
  const assert = require('assert'), e = require('./engine.js');
  const at = n => e.formatDate(e.shiftDate(new Date(), n + 'D'), 'DD/MM/YYYY');
  const out = async code => (await e.render(code, {})).parts.map(p => p.v).join('');
  assert.equal(await out('{=hoy()}|{=hoy(-1)}|{=today(7)}'), `${at(0)}|${at(-1)}|${at(7)}`);
  for (const [def, n] of [['hoy()', 0], ['Hoy(7)', 7], ['{=hoy(2)}', 2]]) assert.equal(await out(`{formdate: DD/MM/YYYY; name=f; default=${def}}`), at(n));
  assert.equal(await out('{formdate: DD/MM/YYYY; name=f; default=05/03/2026}'), '05/03/2026');
  console.log('hoy OK');
})().catch(err => { console.error(err); process.exit(1); });
