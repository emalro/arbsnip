// Celebración al insertar: confeti y un aviso. No intercepta clics y se borra sola.
(function (root) {
  const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#ef4444'];
  const rand = (a, b) => a + Math.random() * (b - a);
  // Sonido al insertar: una hoja que se apoya (roce de papel + golpecito grave), corto y a volumen bajo.
  // Si insertás varios seguidos (por ejemplo, probando un snippet), suena como mucho una vez cada 2 segundos.
  let lastChime = 0;
  function paper(ac, out, t) {
    // Roce: ruido filtrado que baja de agudo a medio, como una hoja que se desliza.
    const noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.25), ac.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), band = ac.createBiquadFilter(), swish = ac.createGain();
    src.buffer = noise;
    band.type = 'bandpass';
    band.Q.value = 0.9;
    band.frequency.setValueAtTime(5200, t);
    band.frequency.exponentialRampToValueAtTime(1400, t + 0.16);
    swish.gain.setValueAtTime(0, t);
    swish.gain.linearRampToValueAtTime(0.9, t + 0.025);
    swish.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(band).connect(swish).connect(out);
    src.start(t);
    // Golpecito: la hoja que queda sobre la pila.
    const thump = ac.createOscillator(), tap = ac.createGain();
    thump.frequency.setValueAtTime(170, t + 0.14);
    thump.frequency.exponentialRampToValueAtTime(70, t + 0.22);
    tap.gain.setValueAtTime(0, t + 0.14);
    tap.gain.linearRampToValueAtTime(0.7, t + 0.15);
    tap.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    thump.connect(tap).connect(out);
    thump.start(t + 0.14);
    thump.stop(t + 0.26);
  }
  function chime(force) {
    if (!force && Date.now() - lastChime < 2000) return;
    lastChime = Date.now();
    try {
      const ac = new AudioContext(), out = ac.createGain();
      out.gain.value = 0.12;
      out.connect(ac.destination);
      paper(ac, out, ac.currentTime);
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
  root.paperSound = paper;
})(globalThis);
