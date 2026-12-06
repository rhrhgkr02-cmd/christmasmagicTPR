/* ==========================================================================
   effects.js — 눈송이 · 마법 입자 · 눈보라 효과 (Canvas 2D)
   · 저사양 기기를 감지하면 입자 수를 자동으로 줄입니다.
   · 동작 줄이기(prefers-reduced-motion) 설정을 존중합니다.
   · pointer-events 가 없어 클릭을 방해하지 않습니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const FX = {};
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const MAX_FLAKES = 220;
  const MAX_SPARKS = 400;

  let canvas = null;
  let ctx = null;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let flakes = [];
  let sparks = [];
  let snowLevel = 0;          // 0 ~ 3 : 눈 양 (처음에는 눈이 내리지 않음 — 눈의 마법을 쓰면 시작)
  let blizzardUntil = 0;      // 눈보라 종료 시각
  let spawnAcc = 0;
  let lastT = 0;
  let frameAvg = 16;
  let slowFrames = 0;
  let lowPerf = false;

  function resize() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function newFlake(initial) {
    return {
      x: Math.random() * W,
      y: initial ? Math.random() * H : -12,
      r: 0.9 + Math.random() * 2.4,
      vy: 0.5 + Math.random() * 1.1,
      vx: Math.random() * 0.6 - 0.3,
      a: 0.35 + Math.random() * 0.55,
      ph: Math.random() * Math.PI * 2
    };
  }

  function update(dt) {
    const blizzard = performance.now() < blizzardUntil;
    const perLevel = lowPerf ? 6 : 14;
    const rate = snowLevel * perLevel + (blizzard ? 26 : 0);   // 초당 생성 수
    spawnAcc += rate * dt;
    while (spawnAcc >= 1 && flakes.length < MAX_FLAKES) {
      flakes.push(newFlake(false));
      spawnAcc -= 1;
    }
    if (spawnAcc > 1) spawnAcc = 0;

    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.y += f.vy * dt * 60;
      f.x += (f.vx + (blizzard ? 3.2 : 0)) * dt * 60 + Math.sin(f.ph + f.y / 60) * 0.25;
      if (f.y > H + 12 || f.x > W + 20 || f.x < -20) flakes.splice(i, 1);
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.vy += 0.06 * dt * 60;
      s.life -= s.dec * dt * 60;
      if (s.life <= 0) sparks.splice(i, 1);
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    for (const f of flakes) {
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#f4f7ff';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(t) {
    requestAnimationFrame(loop);
    const elapsed = lastT ? t - lastT : 16;
    lastT = t;
    const dt = Math.min(0.05, elapsed / 1000);

    /* 프레임 시간을 측정해 느리면 입자를 줄입니다 (저사양 기기 대응) */
    frameAvg = frameAvg * 0.95 + elapsed * 0.05;
    slowFrames = frameAvg > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    lowPerf = slowFrames > 90;

    update(dt);
    draw();
  }

  /* ----- 공개 API ----- */

  FX.init = function (canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(loop);
  };

  /* 눈 양 조절: 0(없음) ~ 3(많음) */
  FX.setSnow = function (level) {
    snowLevel = Math.max(0, Math.min(3, level));
  };

  /* 눈보라: ms 동안 바람이 강해집니다 */
  FX.blizzard = function (ms) {
    blizzardUntil = performance.now() + (ms || 2500);
  };

  /* 마법 불꽃(반짝이 입자): 화면 좌표 (x, y) 에서 퍼져 나갑니다 */
  FX.burst = function (x, y, color, count) {
    let n = count || 36;
    if (reduceMotion) n = Math.ceil(n / 3);
    if (lowPerf) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.5;
      sparks.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        life: 1,
        dec: 0.012 + Math.random() * 0.02,
        r: 1.2 + Math.random() * 2.2,
        color: color || '#f3d88f'
      });
    }
    if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS);
  };

  CMA.FX = FX;
})(window.CMA = window.CMA || {});
