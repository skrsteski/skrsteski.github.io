// A small ball on a hilly line, one per post. The hills come from the title.
// While the pointer is over the box, the ball tries to follow it.
(() => {
  const W = 150, H = 64, R = 6;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('.writing-hills').forEach((svg) => {
    const box = svg.closest('.writing-item');
    let seed = 2166136261;
    for (const c of svg.dataset.seed) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const waves = [[1.2, 6], [2.3, 6]].map(([f, a]) => ({
      f: (f + rand() * 0.7) * 2 * Math.PI / W, a: a * (0.8 + rand() * 0.4), p: rand() * 2 * Math.PI,
    }));
    // Both ends curl up, so the ball stays on the line.
    const side = (x) => (x / W) * 2 - 1;
    const y = (x) => H * 0.62 + waves.reduce((s, w) => s + w.a * Math.sin(w.f * x + w.p), 0) - 16 * side(x) ** 8;
    const slope = (x) => waves.reduce((s, w) => s + w.a * w.f * Math.cos(w.f * x + w.p), 0) - 256 / W * side(x) ** 7;

    let d = '';
    for (let x = 0; x <= W; x += 2) d += `${x ? 'L' : 'M'}${x} ${y(x).toFixed(2)}`;
    svg.querySelector('path').setAttribute('d', d);

    const ball = svg.querySelector('circle');
    let x = W * (0.25 + rand() * 0.5), v = 0, target = null, last = 0, frame = 0;

    const step = (dt) => {
      const pull = target === null ? 0 : Math.max(-620, Math.min(620, (target - x) * 30));
      v = (v + (420 * slope(x) + pull) * dt) * Math.exp(-2.2 * dt);
      x += v * dt;
      if (x < R || x > W - R) { x = Math.max(R, Math.min(W - R, x)); v *= -0.4; }
    };
    const draw = () => {
      const m = slope(x), n = Math.hypot(1, m);
      ball.setAttribute('transform', `translate(${(x + R * m / n).toFixed(2)} ${(y(x) - R / n).toFixed(2)})`);
    };
    const tick = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      step(dt / 2); step(dt / 2);
      draw();
      const resting = target === null && Math.abs(v) < 0.5 && Math.abs(slope(x)) < 0.02;
      frame = resting ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

    for (let i = 0; i < 1500; i++) step(0.01);
    v = 0;
    draw();
    if (still) return;

    box.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const b = box.getBoundingClientRect();
      target = (e.clientX - b.left) / b.width * W;
      wake();
    });
    box.addEventListener('pointerleave', () => { target = null; wake(); });
  });
})();
