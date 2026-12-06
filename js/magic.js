/* ==========================================================================
   magic.js — 카메라 화면 위의 마법 오브젝트 (화면 속 상호작용)
   · 손을 들면   → 마법봉이 손에 나타남
   · 손을 흔들면 → 마법봉 끝에서 폭죽이 터짐
   · 코를 터치하면 → 화면 속 코가 빨갛게 됨
   · 하트를 만들면 → 네온 하트가 반짝이고 반짝이 가루가 떨어짐
   · 오른쪽으로 숙이면 → 왼쪽 위에서 똥이 떨어짐
   · 왼쪽으로 숙이면 → 오른쪽 위에서 쓰레기 봉투가 떨어짐
   · 미션 성공 → 메리 크리스마스 · 트리 · 루돌프 스티커가 튀어나옴
   그림은 img/fx/ 의 원본 요소 그림을 그대로 씁니다 (배경만 투명 처리).
   ========================================================================== */
(function (CMA) {
  'use strict';

  const DIR = 'img/fx/';
  const NAMES = ['wand', 'firework', 'sparkle', 'poop', 'trash', 'tree', 'reindeer', 'merry',
                 'gift-red', 'gift-blue', 'snow1', 'snow2', 'snow3'];
  const IMG = {};
  // 그림은 js/assets.js 에 담긴 데이터를 우선 씀 (파일로 열어도 사진 캔버스가 오염되지 않도록)
  const EMB = (window.CMA_IMG || {});
  const srcOf = (p) => EMB[p] || p;
  NAMES.forEach((n) => { const im = new Image(); im.src = srcOf(DIR + n + '.png'); IMG[n] = im; });
  // 새 장식 스티커 (img/deco, 투명 배경 개별 PNG) — 몸에 붙여 씀
  const DECO_DIR = 'img/deco/';
  const DECO_NAMES = ['wand-gold', 'wand-snow', 'crown-gold', 'hat-elf', 'antler-headband', 'hat-santa',
    'orb-red', 'wings-angel', 'outfit-elf', 'belt-santa', 'candy-cane', 'trail-gold', 'snow-cluster',
    'gift-cluster', 'gift-burst', 'snowman', 'circle-snow', 'tree-deco', 'shooting-star', 'snowflake-big',
    'swirl-blue', 'sparkle-stars', 'fireworks', 'gift-pile', 'banner-merry'];
  const DECO = {};
  DECO_NAMES.forEach((n) => { const im = new Image(); im.src = srcOf(DECO_DIR + n + '.png'); DECO[n] = im; });
  const imgOf = (it) => (it.deco ? DECO[it.img] : IMG[it.img]);

  const NOSE = 0, LS = 11, RS = 12, LW = 15, RW = 16;
  const COOL = { fire: 1200, drop: 1800, heart: 2600, laser: 180, rein: 2500 };
  const RAISE = 0.4;                 // 손목이 어깨 중심보다 이만큼 위 → 손을 든 것
  const WAND_ANG = 0.35;             // 마법봉을 살짝 오른쪽으로 기울여 끝이 화면 안에 있게 함

  let st = null;                     // 상태 (reset 으로 초기화)
  let raf = 0;
  let view = null;                   // { ctx, cvs } 렌더링 대상

  function newState() {
    return {
      trk: {
        wave: new CMA.Motion.Tracker('wave'),
        left: new CMA.Motion.Tracker('leanLeft'),
        right: new CMA.Motion.Tracker('leanRight'),
        spread: new CMA.Motion.Tracker('armsSpread')
      },
      items: [],
      heartSince: 0,
      wandIdx: null, wandOn: 0, tip: null,
      gifts: { L: null, R: null }, hipPts: [], torso: null, W: 0, H: 0, flakes: [], energy: 0, energyAt: 0, snowOn: false, snowOnAt: 0, snowT: 0, bodyPts: [], prevW: null,
      nose: null, noseRed: false, hold: false,
      unit: 100, last: {}, W: 0, H: 0
    };
  }

  function reset() {
    const hold = !!(st && st.hold);          // 포토 찬스의 '계속 떠 있기'는 화면 초기화에도 유지
    st = newState();
    st.hold = hold;
  }

  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const easeOutBack = (p) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };

  function canFire(kind, now) {
    if (now - (st.last[kind] ?? -1e9) < COOL[kind]) return false;
    st.last[kind] = now;
    return true;
  }

  /* 지금 단계에서 쓰는 동작만 마법을 일으킵니다. 목록이 없으면(null) 모두 허용 */
  let allowed = null;
  function setAllowed(list) { allowed = list || []; }
  const ok = (id) => allowed === null || allowed.indexOf(id) !== -1;

  /* 한 번의 포즈 결과를 받아 상태를 갱신합니다. map: 정규화 좌표 → 화면 픽셀 (거울 보정 포함) */
  function update(lm, now, aspect, map, W, H) {
    if (!st) reset();
    st.W = W; st.H = H;
    const a = lm ? CMA.Motion.analyze(lm, aspect) : null;
    if (!a) {
      st.trk.wave.reset(); st.trk.left.reset(); st.trk.right.reset(); st.trk.spread.reset(); st.heartSince = 0;
      st.energy = 0; st.snowOn = ok('wave'); st.prevW = null;
      st.gifts = { L: null, R: null };
      st.wandIdx = null;
      return;
    }
    const P = (i) => map(lm[i]);
    st.unit = dist(P(LS), P(RS)) || W * 0.2;
    /* 팔 위치(팔꿈치~손목 중간): 팔에 붙는 루돌프가 따라다니도록 */
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    st.armPos = { L: mid(P(13), P(LW)), R: mid(P(14), P(RW)) };
    st.bodyPts = [P(LW), P(RW), P(13), P(14), P(NOSE)];   // 눈송이가 피해 갈 몸 위치
    st.hipPts = [P(23), P(24)];
    st.torso = { ls: P(LS), rs: P(RS), lh: P(23), rh: P(24) };
    /* 머리 기준: 두 눈 가운데 높이, 두 귀 사이 너비 (왕관이 머리 꼭대기에 앉도록) */
    st.head = (lm[2] && lm[5] && lm[7] && lm[8]) ? {
      cx: (P(7).x + P(8).x) / 2, eyeY: (P(2).y + P(5).y) / 2,
      w: Math.max(dist(P(7), P(8)), st.unit * 0.35)
    } : null;

    /* 마법봉: 손을 들면 그 손에 나타남 (오른손 우선) */
    const raiseOk = ok('bothHandsUp') || ok('rightHandUp') || ok('leftHandUp') || ok('wave');
    if (raiseOk && a.rw.Y < -RAISE) { st.wandIdx = RW; st.wandOn = now; }
    else if (raiseOk && a.lw.Y < -RAISE) { st.wandIdx = LW; st.wandOn = now; }
    const wandVisible = st.wandIdx !== null && now - st.wandOn < 350;
    if (!wandVisible) st.wandIdx = null;

    /* 코 터치: 손목이 코 근처에 가면 코가 빨갛게 */
    if (ok('touchNose') && lm[NOSE] && (lm[NOSE].visibility ?? 1) > 0.4) {
      const N = P(NOSE);
      st.nose = N;
      const upY = CMA.Motion.TH.noseMaxY;
      if (!st.noseRed && ((a.lw.Y < upY && dist(N, P(LW)) < st.unit * 0.6) ||
                          (a.rw.Y < upY && dist(N, P(RW)) < st.unit * 0.6))) st.noseRed = true;
    }

    if (wandVisible) {
      const w = wandSize();
      const wr = P(st.wandIdx);
      const g = wandGeom();
      const lx = 0.8 * g.ww, ly = -0.85 * g.hh;     // 별 끝 위치 (손잡이는 손목에 쥐어짐)
      const c = Math.cos(WAND_ANG), sn = Math.sin(WAND_ANG);
      st.tip = { x: wr.x + lx * c - ly * sn, y: wr.y + lx * sn + ly * c, wrist: wr };
    } else {
      st.tip = null;
    }

    /* 손을 흔들면 → 마법봉 끝에서 폭죽 */
    const wr = ok('wave') ? st.trk.wave.update(a, now) : (st.trk.wave.reset(), null);
    /* 양손 흔들기 중에는 두 손에서 레이저가 뻗어 나감 */
    if ((st.energy > 0.15 || (wr && wr.active && wr.progress > 0)) && canFire('laser', now)) {
      spawnLasers(P(LW).x, P(LW).y, now, H);
      spawnLasers(P(RW).x, P(RW).y, now, H);
    }
    if (wr && wr.done) {
      /* 폭죽은 오른쪽 위 장면 창과 위쪽 안내 문구를 피해 화면 가운데 쪽에서 터지게 합니다 */
      const tx = st.tip ? st.tip.x : W * 0.5, ty = st.tip ? st.tip.y : H * 0.4;
      if (canFire('fire', now)) spawnFire(Math.min(W * 0.66, Math.max(W * 0.2, tx)), Math.max(H * 0.34, ty), now);
      st.trk.wave.reset();
    }

    /* 선물: 흔들기 단계에서 손을 들면 그 손에 달림. 선물이 흔들리는 양도 흔들기로 셈 */
    const hands = { L: { p: P(LW), up: a.lw.Y < -0.1 }, R: { p: P(RW), up: a.rw.Y < -0.1 } };
    let giftStep = 0;
    for (const k of ['L', 'R']) {
      const h = hands[k];
      if (!ok('wave') || !h.up) { st.gifts[k] = null; continue; }
      let g = st.gifts[k];
      if (!g) {
        g = { x: h.p.x, y: h.p.y, vx: 0, vy: 0, img: k === 'L' ? 'gift-red' : 'gift-blue' };
        st.gifts[k] = g;
      }
      const tx = h.p.x, ty = h.p.y - st.unit * 0.25;     // 손 위쪽에 매달린 느낌
      g.vx = (g.vx + (tx - g.x) * 0.25) * 0.8;          // 스프링: 손을 따라가다 출렁임
      g.vy = (g.vy + (ty - g.y) * 0.25) * 0.8;
      g.x += g.vx; g.y += g.vy;
      giftStep += Math.abs(g.vx) / st.unit;
    }

    /* 흔들기 에너지: 팔을 들었거나 벌린 동안 손목이 움직인 양을 쌓음 (느슨한 흔들기 판정) */
    const armsRaised = a.lw.Y < -0.1 || a.rw.Y < -0.1 || Math.abs(a.lw.X - a.rw.X) > 1.6;
    const waveOk = ok('wave');
    const pv = st.prevW;
    if (pv && armsRaised && waveOk) {
      const mv = (p, q) => Math.abs(p.X - q.X) + Math.abs(p.Y - q.Y);
      if (now - st.energyAt > 1800) st.energy = 0;
      st.energy += Math.max(mv(a.lw, pv.lw), mv(a.rw, pv.rw)) + giftStep * 0.5;
      st.energyAt = now;
    } else if (now - st.energyAt > 600) {
      st.energy = 0;
    }
    st.prevW = { lw: a.lw, rw: a.rw };
    st.snowOn = waveOk;                      // 흔들기 단계에서는 팔 상태와 관계없이 눈이 떠 있음
    if (st.snowOn) st.snowOnAt = now;
    if (waveOk && st.energy >= CMA.Motion.TH.wavePath) {
      const tx = st.tip ? st.tip.x : W * 0.5, ty = st.tip ? st.tip.y : H * 0.4;
      if (canFire('fire', now)) spawnFire(Math.min(W * 0.66, Math.max(W * 0.2, tx)), Math.max(H * 0.34, ty), now);
      st.energy = 0;
      st.trk.wave.reset();
    }

    /* 양팔 벌리기 → 양쪽 팔에 루돌프가 하나씩 */
    const sp = ok('armsSpread') ? st.trk.spread.update(a, now) : (st.trk.spread.reset(), null);
    if (sp && sp.done) {
      if (canFire('rein', now)) {
      }
      st.trk.spread.reset();
    }

    /* 하트 만들기 → 네온 하트 + 반짝이 가루 (두 손을 가슴 앞에서 모음) */
    const TH = CMA.Motion.TH;
    const close = Math.hypot(a.lw.X - a.rw.X, a.lw.Y - a.rw.Y) < TH.heartClose;
    const heartPose = ok('heart') && close &&
      a.lw.Y > TH.heartMinY && a.lw.Y < TH.heartMaxY &&
      a.rw.Y > TH.heartMinY && a.rw.Y < TH.heartMaxY;
    if (heartPose) {
      if (!st.heartSince) st.heartSince = now;
      if (now - st.heartSince >= 500) {
        st.heartSince = 0;
        if (canFire('heart', now)) {
          spawnHeart((P(LW).x + P(RW).x) / 2, (P(LW).y + P(RW).y) / 2, now);
        }
      }
    } else {
      st.heartSince = 0;
    }

    /* 오른쪽으로 숙이면 → 왼쪽에서 똥, 왼쪽으로 숙이면 → 오른쪽에서 쓰레기 */
    const rR = ok('leanRight') ? st.trk.right.update(a, now) : (st.trk.right.reset(), { done: false });
    if (rR.done) {
      if (canFire('drop', now)) spawnDrop('poop', W * (0.14 + Math.random() * 0.16), H, now);
      st.trk.right.reset();
    }
    const rL = ok('leanLeft') ? st.trk.left.update(a, now) : (st.trk.left.reset(), { done: false });
    if (rL.done) {
      if (canFire('drop', now)) spawnDrop('trash', W * (0.70 + Math.random() * 0.16), H, now);
      st.trk.left.reset();
    }
  }

  /* 마법봉 크기 (몸 크기 기준, 절반 가까이 줄인 값) */
  function wandGeom() { const w = wandSize(); return { ww: w.width * 0.6, hh: w.height * 0.6 }; }

  function wandSize() {
    const img = IMG.wand;
    const width = (st && st.unit ? st.unit : 100) * 1.0;
    const ratio = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1.03;
    return { width, height: width * ratio };
  }

  /* ----- 생성 ----- */
  function spawnFire(x, y, now) {
    st.items.push({ type: 'fire', x, y, t0: now, life: 900 });
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2, sp = 0.15 + Math.random() * 0.25;
      st.items.push({ type: 'spark', x0: x, y0: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.1,
        g: 0.00025, size: st.unit * (0.12 + Math.random() * 0.1), t0: now, life: 1000 });
    }
  }

  function spawnHeart(x, y, now) {
    st.items.push({ type: 'heart', x, y, t0: now, life: 2600, r: st.unit * 0.55 });
    for (let i = 0; i < 36; i++) {
      const ang = Math.random() * Math.PI * 2, sp = 0.05 + Math.random() * 0.22;
      st.items.push({ type: 'spark', x0: x, y0: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.08,
        g: 0.00022, size: st.unit * (0.1 + Math.random() * 0.14), t0: now, life: 1800 });
    }
  }

  /* 흔들기 눈송이: 팔을 든 동안 눈이 흩뿌려지고, 몸(손·팔·머리)을 피해 흩어짐 */
  const FLAKE_N = 45;
  function newFlake(W, H, top) {
    return {
      x: Math.random() * W, y: top ? -20 - Math.random() * H * 0.2 : Math.random() * H,
      vx: 0, vy: 0, fall: 0.03 + Math.random() * 0.04, r: st.unit * (0.1 + Math.random() * 0.08),
      rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.002,
      ph: Math.random() * Math.PI * 2, alpha: 0,
      img: 'snow' + (1 + ((Math.random() * 3) | 0))   // 준비된 눈송이 그림 중 하나
    };
  }

  function snowTick(now, W, H) {
    const dt = Math.min(50, now - (st.snowT || now));
    st.snowT = now;
    const on = st.snowOn || now - st.snowOnAt < 300;   // 잠깐 놓쳐도 눈이 깜빡이지 않게
    while (on && st.flakes.length < FLAKE_N) st.flakes.push(newFlake(W, H, false));
    const agit = 1 + Math.min(2, st.energy);          // 많이 흔들수록 눈이 더 요동침
    const R = st.unit * 1.4;
    st.flakes.forEach((f) => {
      for (const p of st.bodyPts) {
        if (!p) continue;
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy);
        if (d < R && d > 0.1) {
          const k = (1 - d / R) * 0.9;
          f.vx += (dx / d) * k * dt * 0.006 * agit;
          f.vy += (dy / d) * k * dt * 0.006 * agit;
        }
      }
      const damp = Math.pow(0.98, dt / 16);
      f.vx *= damp; f.vy *= damp;
      f.ph += dt * 0.004;
      f.x += (f.vx + Math.sin(f.ph) * 0.04) * dt;
      f.y += (f.vy + f.fall) * dt;
      f.rot += f.spin * dt;
      if (f.y > H + 20) { Object.assign(f, newFlake(W, H, true)); f.alpha = 0; }
      if (f.x < -20) f.x = W + 10;
      if (f.x > W + 20) f.x = -10;
      f.alpha = on ? Math.min(1, f.alpha + dt / 300) : f.alpha - dt / 400;
    });
    st.flakes = st.flakes.filter((f) => f.alpha > 0);
  }

  /* 선물: 손에 매달려 흔들림 (그림은 img/fx/gift-*.png) */
  function drawGift(ctx, g, unit, now) {
    const img = IMG[g.img];
    const w = unit * 0.6;
    const h = (img && img.naturalWidth) ? w * img.naturalHeight / img.naturalWidth : w;
    const rot = Math.sin(now * 0.012 + g.x * 0.01) * 0.12 + g.vx * 0.03;
    drawSprite(ctx, img, g.x, g.y, w, h, rot, 1);
  }

  /* 눈송이: 빛나는 흰 결정 (잘 보이도록 굵은 선 + 부드러운 빛 번짐) */
  function drawFlake(ctx, f) {
    const a = Math.max(0, Math.min(1, f.alpha));
    if (a <= 0) return;
    const img = IMG[f.img];
    if (img && img.complete && img.naturalWidth) {       // 눈송이 그림(img/fx/snow*.png)을 씀
      const w = f.r * 2.6, h = w * img.naturalHeight / img.naturalWidth;
      drawSprite(ctx, img, f.x, f.y, w, h, f.rot, a);
      return;
    }
    ctx.save();
    ctx.globalAlpha = a;
    const halo = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.7);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
    halo.addColorStop(1, 'rgba(200, 235, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, f.r * 0.14);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.moveTo(0, 0); ctx.lineTo(0, -f.r);
      ctx.moveTo(0, -f.r * 0.55); ctx.lineTo(-f.r * 0.3, -f.r * 0.82);
      ctx.moveTo(0, -f.r * 0.55); ctx.lineTo(f.r * 0.3, -f.r * 0.82);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* ----- 단계 성공 효과: config.js 의 step.fx 이름으로 지정 (여러 개는 + 로 이음) ----- */
  const FX_SNOW = ['snow1', 'snow2', 'snow3'];
  const FX_GIFTS = ['gift-red', 'gift-blue', 'gift-red2', 'gift-blue2', 'gift-green', 'gift-yellow'];
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];

  /* 몸 기준 위치: head(코 위), L·R(손목), bottom(화면 아래), center(가운데) */
  function anchorOf(name) {
    const W = st.W || 640, H = st.H || 480;
    if (name === 'head') return st.nose || { x: W * 0.5, y: H * 0.3 };
    if (name === 'crown') {                  // 왕관 아랫부분 위치: 눈 높이에서 머리 꼭대기 쪽으로 (귀 너비 기준)
      if (st.head) return { x: st.head.cx, y: st.head.eyeY - 0.6 * st.head.w };
      const p = st.nose || { x: W * 0.5, y: H * 0.3 };
      return { x: p.x, y: p.y - 0.4 * (st.unit || 120) };
    }
    if (name === 'L') return (st.bodyPts && st.bodyPts[0]) || { x: W * 0.3, y: H * 0.4 };
    if (name === 'R') return (st.bodyPts && st.bodyPts[1]) || { x: W * 0.7, y: H * 0.4 };
    if (name === 'bottom') return { x: W * 0.5, y: H * 0.85 };
    const T = st.torso;
    if (T && name === 'top') return { x: (T.ls.x + T.rs.x) / 2, y: (T.ls.y + T.rs.y) / 2 };
    if (T && name === 'hips') return { x: (T.lh.x + T.rh.x) / 2, y: (T.lh.y + T.rh.y) / 2 };
    if (T && name === 'torso') return { x: (T.ls.x + T.rs.x + T.lh.x + T.rh.x) / 4, y: (T.ls.y + T.rs.y + T.lh.y + T.rh.y) / 4 };
    return { x: W * 0.5, y: H * 0.5 };
  }

  function addFx(it, now) {
    const o = Object.assign({ type: 'fx', t0: now, life: 3000, last: now }, it);
    if (st.hold) o.life = Infinity;          // 사진 찍기 전까지 계속 떠 있음
    st.items.push(o);
  }

  function giftsRise(lo, hi, now) {
    const W = st.W || 640, H = st.H || 480, u = st.unit || 120;
    for (let i = 0; i < 6; i++) {
      addFx({ kind: 'drift', img: pickOf(FX_GIFTS), x: W * (lo + Math.random() * (hi - lo)), y: H + 40,
        vx: (Math.random() - 0.5) * 0.02, vy: -(0.12 + Math.random() * 0.1), size: u * 0.6, spin: 0.0015, life: 3200 }, now);
    }
  }

  function playFx1(name, now) {
    const W = st.W || 640, H = st.H || 480, u = st.unit || 120;
    switch (name) {
      case 'snowCrown':    // 머리 위 얼음(금) 왕관 + 눈꽃 파편
        // 머리 위: 눈·귀 기준으로 왕관 아랫변을 머리 꼭대기에 맞춤
        const hw = st.head ? st.head.w : u * 0.45;
        return addFx({ kind: 'sprite', deco: true, img: 'crown-gold', anchor: 'crown', hang: true, size: 1.25 * hw, life: 3200, pop: true }, now);
      case 'snowBurst':    // 눈꽃 마법진 한 개 (팔 벌리기, 절반 크기)
        return addFx({ kind: 'sprite', deco: true, img: 'circle-snow', anchor: 'bottom', size: 1.6 * u, life: 3000, pop: true, bottom: true }, now);
      case 'sparkleRain':  // 파란 눈송이 뭉치 + 반짝이 눈
        for (let i = 0; i < 6; i++) {
          addFx({ kind: 'drift', deco: true, img: 'snow-cluster', x: Math.random() * W, y: -40 - Math.random() * H * 0.3,
            vx: (Math.random() - 0.5) * 0.03, vy: 0.1 + Math.random() * 0.1, size: u * (0.7 + Math.random() * 0.4), spin: 0.002, life: 3400 }, now);
        }
        for (let i = 0; i < 40; i++) {
          addFx({ kind: 'drift', img: 'sparkle', x: Math.random() * W, y: -30 - Math.random() * H * 0.3,
            vx: (Math.random() - 0.5) * 0.03, vy: 0.1 + Math.random() * 0.14, size: u * (0.25 + Math.random() * 0.2), spin: 0.003, life: 3400 }, now);
        }
        return;
      case 'giftRise':     // 선물 더미가 바닥에서 솟음
        addFx({ kind: 'sprite', deco: true, img: 'gift-pile', anchor: 'bottom', size: 3 * u, life: 3200, pop: true, bottom: true }, now);
        return giftsRise(0.1, 0.9, now);
      case 'giftRightRise': return giftsRise(0.6, 0.92, now);
      case 'giftLeftRise':  return giftsRise(0.08, 0.4, now);
      case 'firework':     // 선물 폭발 + 폭죽
        addFx({ kind: 'sprite', deco: true, img: 'gift-burst', anchor: 'center', size: 2.4 * u, life: 2600, pop: true }, now);
        return spawnFire(W * 0.5, H * 0.3, now);
      case 'wandGold':     // 금빛 마법봉 (오른손) + 황금 별가루 궤적
        addFx({ kind: 'sprite', deco: true, img: 'wand-gold', anchor: 'R', dx: 0.25 * u, dy: 0.1 * u, size: 0.9 * u, life: 2600, pop: true }, now);
        return addFx({ kind: 'sprite', deco: true, img: 'trail-gold', anchor: 'L', dx: -0.25 * u, size: 1.1 * u, life: 2600, pop: true }, now);
      case 'wandRed':      // 붉은 구슬 (왼손)
        return addFx({ kind: 'sprite', deco: true, img: 'orb-red', anchor: 'L', dx: -0.25 * u, dy: 0.1 * u, size: 0.45 * u, life: 2400, pop: true }, now);
      case 'noseGlow':     // 루돌프 뿔 머리띠 + 빨간 코 빛
        st.noseRed = true;
        return addFx({ kind: 'sprite', deco: true, img: 'antler-headband', anchor: 'head', dy: -0.2 * u, size: 0.9 * u, life: 3200, pop: true }, now);
      case 'treeBase':     // 트리 밑동
        return addFx({ kind: 'sprite', deco: true, img: 'tree-deco', anchor: 'bottom', size: u * 3, life: 3400, pop: true, bottom: true }, now);
      case 'treeBranches': // 천사 날개 한 개 (팔 벌리기, 절반 크기)
        return addFx({ kind: 'sprite', deco: true, img: 'wings-angel', anchor: 'top', size: 1.5 * u, life: 3000, pop: true }, now);
      case 'treeStar': return addFx({ kind: 'sprite', img: 'star', anchor: 'head', dy: -1.7 * u, size: u * 1.1, life: 3400, pop: true }, now);
      case 'goldBelt':     // 산타 벨트 (엉덩이)
        return addFx({ kind: 'sprite', deco: true, img: 'belt-santa', anchor: 'hips', size: 2.2 * u, life: 3200, pop: true }, now);
      case 'elfGlow':      // 엘프 옷 (몸통) + 초록 빛
        addFx({ kind: 'sprite', deco: true, img: 'outfit-elf', anchor: 'torso', size: 2.2 * u, life: 3200, pop: true }, now);
        return addFx({ kind: 'ring', anchor: 'center', color: '#7dff9a', size: u * 1.6, life: 2600 }, now);
      case 'finale':       // 최종 피날레 불꽃놀이 한 개 (팔 벌리기, 절반 크기)
        return addFx({ kind: 'sprite', deco: true, img: 'fireworks', anchor: 'center', size: 1.5 * u, life: 3000, pop: true }, now);
      default: return;
    }
  }

  /* 단계 성공 시 호출: 그 단계에 지정된 효과를 띄움 */
  function stepFx(step) {
    if (!st || !step || !step.fx) return;
    const now = performance.now();
    step.fx.split('+').forEach((n) => playFx1(n.trim(), now));
  }

  /* 레이저: 손목에서 여러 방향으로 빨리 뻗었다가 사라짐 */
  function spawnLasers(x, y, now, H) {
    const colors = ['#ff3b4f', '#5dff8a', '#ff7ad9', '#ffe08a'];
    for (let i = 0; i < 3; i++) {
      st.items.push({ type: 'laser', x0: x, y0: y, ang: Math.random() * Math.PI * 2,
        len: H * (0.3 + Math.random() * 0.35), color: colors[(Math.random() * colors.length) | 0],
        t0: now, life: 520 });
    }
  }

  /* 떨어지는 오브젝트: 화면 위에서 떨어져 바닥 근처에 머문 뒤 사라짐 */
  function spawnDrop(name, x, H, now) {
    const img = IMG[name];
    const size = H * (name === 'poop' ? 0.2 : 0.24);
    const floor = H * 0.86;
    const fallMs = 1100;
    const g = 2 * (floor + size) / (fallMs * fallMs);
    st.items.push({ type: 'drop', img: name, x, y0: -size, g, floor, size, rot0: Math.random() - 0.5,
      t0: now, life: 2400 });
  }

  /* 미션 성공 축하: 스티커가 튀어나옴 */
  function celebrate(now) {
    if (!st) reset();
    const W = st.W || window.innerWidth, H = st.H || window.innerHeight;
    const pops = [
      { img: 'merry', x: W * 0.5, y: H * 0.16, size: W * 0.34, delay: 0 },
      { img: 'tree', x: W * 0.5, y: H * 0.6, size: H * 0.4, delay: 180 },
      { img: 'reindeer', x: W * 0.77, y: H * 0.62, size: H * 0.34, delay: 320 },
      { img: 'gift-red', x: W * 0.26, y: H * 0.66, size: H * 0.2, delay: 460 },
      { img: 'gift-blue', x: W * 0.86, y: H * 0.3, size: H * 0.18, delay: 520 }
    ];
    pops.forEach((p) => st.items.push({ type: 'pop', img: p.img, x: p.x, y: p.y, size: p.size,
      t0: now + p.delay, life: 2800 }));
  }

  /* ----- 그리기 ----- */
  function drawSprite(ctx, img, x, y, w, h, rot, alpha) {
    if (!img || !img.complete || !img.naturalWidth || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function drawNeonHeart(ctx, x, y, R, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.beginPath();
    const k = R / 17;   // 하트 곡선(폭 32, 높이 약 29)을 R 크기로 맞춤
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      if (i === 0) ctx.moveTo(hx * k, -hy * k); else ctx.lineTo(hx * k, -hy * k);
    }
    ctx.closePath();
    ctx.shadowColor = '#7af7ff';
    ctx.shadowBlur = 28;
    ctx.strokeStyle = '#ff7ad9';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  /* 빛나는 빨간 코 (루돌프): 번쩍이는 광택 + 붉은 빛 번짐 */
  function drawNose(ctx, N, r) {
    ctx.save();
    ctx.shadowColor = '#ff1f3d';
    ctx.shadowBlur = r * 2.4;
    const grad = ctx.createRadialGradient(N.x - r * 0.25, N.y - r * 0.25, r * 0.1, N.x, N.y, r);
    grad.addColorStop(0, '#ffd0d4');
    grad.addColorStop(0.35, '#ff3b4f');
    grad.addColorStop(1, '#b0001c');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(N.x, N.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(N.x - r * 0.3, N.y - r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawWand(ctx) {
    if (!st.tip) return;
    const img = IMG.wand;
    const w = wandSize();
    const wr = st.tip.wrist;
    ctx.save();
    ctx.translate(wr.x, wr.y);
    ctx.rotate(WAND_ANG);
    const g = wandGeom();
    ctx.drawImage(img, -0.15 * g.ww, -0.92 * g.hh, g.ww, g.hh);   // 손잡이(왼쪽 아래)가 손목에 쥐어져 있는 모양
    ctx.restore();
  }

  function render(ctx, W, H, now) {
    ctx.clearRect(0, 0, W, H);
    if (!st) reset();
    st.W = W; st.H = H;
    st.snowOn = ok('wave');                  // 흔들기 단계면 팔을 들기 전부터 눈이 떠 있음
    snowTick(now, W, H);
    st.flakes.forEach((f) => drawFlake(ctx, f));
    for (const k of ['L', 'R']) if (st.gifts[k]) drawGift(ctx, st.gifts[k], st.unit, now);
    if (st.noseRed && st.nose) drawNose(ctx, st.nose, st.unit * 0.075);
    drawWand(ctx);

    st.items = st.items.filter((it) => now - it.t0 < it.life);
    st.items.forEach((it) => {
      const t = now - it.t0;
      if (t < 0) return;                       // 아직 시작 전 (축하 스티커 지연)
      if (it.type === 'drop') {
        const y = Math.min(it.y0 + 0.5 * it.g * t * t, it.floor);
        const img = IMG[it.img];
        const h = img.naturalWidth ? it.size * img.naturalHeight / img.naturalWidth : it.size;
        const fade = t > 1800 ? 1 - (t - 1800) / 600 : 1;
        drawSprite(ctx, img, it.x, y + it.size / 2, it.size, h, it.rot0 * 0.6 * Math.min(1, t / 800), fade);
      } else if (it.type === 'fire') {
        const p = t / it.life;
        const fs = st.unit * 1.3 * (0.3 + 0.9 * p);
        drawSprite(ctx, IMG.firework, it.x, it.y, fs, fs, 0, 1 - p);
      } else if (it.type === 'spark') {
        const x = it.x0 + it.vx * t, y = it.y0 + it.vy * t + 0.5 * it.g * t * t;
        const img = IMG.sparkle;
        const h = img.naturalWidth ? it.size * img.naturalHeight / img.naturalWidth : it.size;
        drawSprite(ctx, img, x, y, it.size, h, 0, 1 - t / it.life);
      } else if (it.type === 'heart') {
        const fade = t > it.life - 600 ? (it.life - t) / 600 : 1;
        const flick = 0.88 + 0.12 * Math.sin(t * 0.01);
        drawNeonHeart(ctx, it.x, it.y, it.r * Math.min(1, 0.6 + t / 300), fade * flick);
      } else if (it.type === 'laser') {
        const k = Math.min(1, t / 120);
        const len = it.len * k;
        const x1 = it.x0 + Math.cos(it.ang) * len, y1 = it.y0 + Math.sin(it.ang) * len;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t / it.life);
        ctx.lineCap = 'round';
        ctx.shadowColor = it.color; ctx.shadowBlur = 18;
        ctx.strokeStyle = it.color; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(it.x0, it.y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.shadowBlur = 0; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(it.x0, it.y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.restore();
      } else if (it.type === 'fx') {
        const dt = Math.min(50, now - it.last); it.last = now;
        const fade = Math.min(1, t / 200) * (t > it.life - 600 ? Math.max(0, (it.life - t) / 600) : 1);
        const sc = it.pop ? Math.max(0.01, easeOutBack(Math.min(1, t / 320))) : 1;
        const u = st.unit || 120;
        if (it.kind === 'drift') {
          it.x += it.vx * dt; it.y += it.vy * dt; it.rot = (it.rot || 0) + (it.spin || 0) * dt;
          const img = imgOf(it);
          const h = img && img.naturalWidth ? it.size * img.naturalHeight / img.naturalWidth : it.size;
          drawSprite(ctx, img, it.x, it.y, it.size, h, it.rot, fade);
        } else if (it.kind === 'sprite') {
          const p = anchorOf(it.anchor);
          const img = imgOf(it);
          const w = it.size * sc;
          const h = img && img.naturalWidth ? w * img.naturalHeight / img.naturalWidth : w;
          it.rot = (it.rot || 0) + (it.spin || 0) * dt;
          const cyRaw = it.hang ? p.y - h / 2 : p.y + (it.dy || 0);   // hang: 앵커가 스프라이트의 아랫변
          const cy = it.bottom ? p.y - h / 2 : (cyRaw - h / 2 < H * 0.06 ? H * 0.06 + h / 2 : cyRaw);   // 화면 위로 잘리지 않게
          drawSprite(ctx, img, p.x + (it.dx || 0), cy, w, h, it.rot, fade);
        } else if (it.kind === 'ring') {
          const p = anchorOf(it.anchor);
          const r = it.size * (0.6 + 0.4 * (t / it.life));
          ctx.save();
          ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = it.color; ctx.lineWidth = 6;
          ctx.shadowColor = it.color; ctx.shadowBlur = 16;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        } else if (it.kind === 'belt' && st.hipPts[0] && st.hipPts[1]) {
          const l = st.hipPts[0], r = st.hipPts[1];
          const ang = Math.atan2(r.y - l.y, r.x - l.x);
          const bw = Math.max(u * 1.2, Math.hypot(r.x - l.x, r.y - l.y) * 1.35), bh = u * 0.24;
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.translate((l.x + r.x) / 2, (l.y + r.y) / 2); ctx.rotate(ang);
          const g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
          g.addColorStop(0, '#fff3a8'); g.addColorStop(0.5, '#f5c542'); g.addColorStop(1, '#b8860b');
          ctx.shadowColor = '#ffd65a'; ctx.shadowBlur = 14;
          ctx.fillStyle = g; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
          ctx.shadowBlur = 0; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 3;
          ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
          ctx.fillStyle = '#fff3a8'; ctx.fillRect(-bh / 2, -bh / 2, bh, bh);   // 버클
          ctx.strokeRect(-bh / 2, -bh / 2, bh, bh);
          ctx.restore();
        } else if (it.kind === 'elf' && st.torso) {
          const T = st.torso;
          ctx.save();
          ctx.globalAlpha = fade * 0.55; ctx.fillStyle = '#2fbf5b';
          ctx.shadowColor = '#7dff9a'; ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.moveTo(T.ls.x, T.ls.y); ctx.lineTo(T.rs.x, T.rs.y);
          ctx.lineTo(T.rh.x, T.rh.y); ctx.lineTo(T.lh.x, T.lh.y);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      } else if (it.type === 'pop') {
        const p = Math.min(1, t / 320);
        const s = Math.max(0.01, easeOutBack(p));
        const fade = t > it.life - 600 ? (it.life - t) / 600 : 1;
        const img = IMG[it.img];
        const h = img.naturalWidth ? it.size * img.naturalHeight / img.naturalWidth : it.size;
        drawSprite(ctx, img, it.x, it.y - t * 0.01, it.size * s, h * s, 0, fade);
      }
    });
  }

  /* ----- 화면 연결 (게임 화면에서만 루프를 돌립니다) ----- */
  function loop() {
    if (!view) return;
    const { ctx, cvs } = view;
    render(ctx, cvs.width, cvs.height, performance.now());
    raf = requestAnimationFrame(loop);
  }

  function start(cvs) {
    if (!cvs) return;
    if (!st) reset();
    cvs.width = cvs.clientWidth || cvs.width;     // 화면 크기에 맞춰 선명하게
    cvs.height = cvs.clientHeight || cvs.height;
    view = { ctx: cvs.getContext('2d'), cvs };
    cancelAnimationFrame(raf);
    loop();
  }

  function stop(cvs) {
    cancelAnimationFrame(raf);
    if (view && view.ctx) view.ctx.clearRect(0, 0, view.cvs.width, view.cvs.height);
    view = null;
    if (cvs) cvs.getContext('2d').clearRect(0, 0, cvs.width, cvs.height);
  }

  /* 점검용: 지금 떠 있는 오브젝트 개수 (화면 동작에는 쓰지 않음) */
  const count = (type) => (st ? st.items.filter((i) => !type || i.type === type).length : 0);

  function setHold(on) { if (!st) reset(); st.hold = !!on; }

  CMA.Magic = { reset, update, render, celebrate, start, stop, count, setAllowed, stepFx, setHold };
})(window.CMA = window.CMA || {});
