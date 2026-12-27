// Celebración al insertar: confeti y un aviso. No intercepta clics y se borra sola.
(function (root) {
  const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444'];
  const rand = (a, b) => a + Math.random() * (b - a);
  // Sonido al insertar: dos notas suaves y cortas, a volumen bajo. Si insertás varios seguidos
  // (por ejemplo, probando un snippet), suena como mucho una vez cada 2 segundos.
  let lastChime = 0;
  function chime(force) {
    if (!force && Date.now() - lastChime < 2000) return;
    lastChime = Date.now();
    try {
      const ac = new AudioContext(), t = ac.currentTime, out = ac.createGain();
      out.gain.value = 0.06;
      out.connect(ac.destination);
      for (const [freq, at] of [[784, 0], [1175, 0.08]]) {
        const osc = ac.createOscillator(), env = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        env.gain.setValueAtTime(0, t + at);
        env.gain.linearRampToValueAtTime(1, t + at + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, t + at + 0.25);
        osc.connect(env).connect(out);
        osc.start(t + at);
        osc.stop(t + at + 0.3);
      }
      setTimeout(() => ac.close(), 700);
    } catch {} // sin audio (o la página lo bloquea): no pasa nada
  }
  function celebrate({ doc = document, confetti = true, anim = true, sound = true, force = false, x = doc.defaultView.innerWidth / 2, y = doc.defaultView.innerHeight / 2, text = 'Insertado' } = {}) {
    if (sound) chime(force);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!confetti && !anim) return;
    const host = document.createElement('atajo-fx');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden';
    host.setAttribute('aria-hidden', 'true');
    const shadow = host.attachShadow({ mode: 'closed' });
    const add = (css, frames, opts, content = '') => {
      const el = document.createElement('div');
      el.style.cssText = 'position:absolute;' + css;
      el.textContent = content;
      shadow.append(el);
      el.animate(frames, { fill: 'forwards', ...opts });
    };
    if (confetti) for (let i = 0; i < 90; i++) {
      const angle = rand(-Math.PI, 0), speed = rand(60, 260), dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed, spin = rand(-720, 720);
      add(`left:${x}px;top:${y}px;width:${rand(5, 10)}px;height:${rand(7, 15)}px;background:${COLORS[i % COLORS.length]};border-radius:${i % 3 ? '2px' : '50%'}`, [
        { transform: 'translate(0,0) rotate(0)', opacity: 1, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { transform: `translate(${dx * 1.3}px,${dy + rand(160, 320)}px) rotate(${spin}deg)`, opacity: 0 },
      ], { duration: rand(1100, 1700) });
    }
    if (anim) add('left:50%;bottom:28px;padding:10px 18px;border-radius:999px;background:linear-gradient(135deg,#6366f1,#ec4899);color:#fff;font:600 14px system-ui;box-shadow:0 8px 28px #0004;white-space:nowrap', [
      { transform: 'translate(-50%,20px) scale(.8)', opacity: 0 },
      { transform: 'translate(-50%,0) scale(1.05)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,0) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,10px)', opacity: 0 },
    ], { duration: 1600 }, '✨ ' + text);
    doc.documentElement.append(host);
    setTimeout(() => host.remove(), 1800);
  }
  root.celebrate = celebrate;
  root.chime = chime;
})(globalThis);
