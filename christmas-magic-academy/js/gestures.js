/* ==========================================================================
   gestures.js — 동작 판정 (Pose Landmarker 랜드마크 → 동작 여부)

   [좌표 규칙 — 가장 중요]
   · MediaPipe 랜드마크 번호는 "학생 기준"입니다.
       11 = 학생의 왼쪽 어깨, 12 = 학생의 오른쪽 어깨, 15 = 학생의 왼손목 ...
   · 판정은 카메라 원본 좌표로 합니다. 화면에 보이는 거울 뒤집기(CSS scaleX)는
     판정에 영향을 주지 않으므로 "오른손"은 언제나 학생의 실제 오른손입니다.
   · 원점은 두 어깨의 중심, 단위는 어깨 너비(sw). Y는 아래로 +.
     → 카메라와의 거리(몸이 크게/작게 보이는 것)에 영향을 받지 않습니다.
   · 가로 좌표는 화면 비율(aspect)을 곱해 세로와 같은 척도로 맞춥니다.

   [기울임 판정]
   · lean = (어깨 중심 X − 엉덩이 중심 X) / sw
   · lean > 0 → 어깨가 원본 화면의 오른쪽(= 학생의 왼쪽)으로 이동 → "왼쪽으로 기울임"
   ========================================================================== */
(function (CMA) {
  'use strict';

  const LM = { NOSE: 0, LS: 11, RS: 12, LE: 13, RE: 14, LW: 15, RW: 16, LH: 23, RH: 24 };

  /* 임계값 — 아이들 체형/카메라 위치에 맞게 여기서 조정하세요 (단위: 어깨 너비 배수) */
  const TH = {
    up: 0.55,          // 손목이 어깨 중심보다 이만큼 위 → '들었다'
    down: 0.2,         // 반대쪽 손목이 이 값보다 낮으면 → '내려져 있다'
    spreadX: 0.85,      // 손목이 어깨 중심에서 이만큼 바깥 → '펼침'
    spreadY: 0.6,      // 펼친 손목의 높이 허용 범위 (어깨 높이 근처여야 '펼치기')
    upGap: 1.8,        // 양손 올리기: 두 손목 사이 가로 거리가 이보다 작아야 (벌려 올리면 '손 벌리기')
    lean: 0.16,        // 어깨-엉덩이 좌우 차이 → '기울임'
    heartClose: 1.0,   // 두 손목 사이 거리 → '하트' 모양(가슴 앞에서 모음)
    heartMinY: 0.1,    // 손목이 어깨선보다 아래(가슴 높이)에 있어야 하트
    heartMaxY: 1.2,
    noseTouch: 0.8,    // 손목과 코 사이 거리 → '코 터치' (어깨 너비 배수, 손목은 손끝보다 아래라 넉넉히)
    noseMaxY: -0.2,    // 코 터치는 손목이 어깨선보다 위에 있을 때만 (가슴의 하트와 구분)
    openHand: 0.3,     // 손가락 끝이 손목에서 이만큼(어깨 너비 배수) 떨어져야 편 손으로 봄
    waveAmp: 0.06,
    wavePath: 1.3,     // 팔을 든 채 손목을 이만큼(어깨 너비 배수) 움직이면 흔들기로 인정 (느슨한 판정)     // 좌우로 이만큼 이상 움직여야 한 번 흔든 것으로 인정
    waveIdleMs: 1200,  // 이 시간 동안 방향 전환이 없으면 흔들기 초기화
    graceMs: 220       // 잠깐 빠진 프레임은 무시 (떨림 방지)
  };

  const STATIC_IDS = ['bothHandsUp', 'rightHandUp', 'leftHandUp', 'armsSpread', 'leanLeft', 'leanRight', 'heart', 'touchNose', 'crossArms', 'handsOnHips', 'clap'];

  /* 몸이 화면 안에 충분히 보이는지 (어깨·엉덩이) */
  function isBodyVisible(lm) {
    if (!lm) return false;
    const idx = [LM.LS, LM.RS];                      // 상체(어깨)만 보이면 충분 — 앉은 자세 대응
    return idx.every(i => {
      const p = lm[i];
      if (!p) return false;
      const v = p.visibility == null ? 1 : p.visibility;
      return v > 0.5 && p.x > 0.01 && p.x < 0.99 && p.y > 0.01 && p.y < 0.99;
    });
  }

  /* 한 프레임의 랜드마크를 판정용 좌표(어깨 중심 기준, 어깨 너비 단위)로 변환 */
  function analyze(lm, aspect) {
    if (!lm || !lm[LM.LS] || !lm[LM.RS]) return null;   // 어깨만 있으면 판정 (책상에 앉아 엉덩이가 가려도 OK)
    const a = aspect || 4 / 3;
    const pt = (i) => ({ x: lm[i].x * a, y: lm[i].y });
    const ls = pt(LM.LS), rs = pt(LM.RS);
    const hipsSeen = [LM.LH, LM.RH].every(i => lm[i] && (lm[i].visibility ?? 1) > 0.5);
    const lh = hipsSeen ? pt(LM.LH) : ls, rh = hipsSeen ? pt(LM.RH) : rs;

    const sw = Math.abs(ls.x - rs.x);
    if (sw < 0.02) return null;                       // 몸이 옆을 보거나 너무 멀리 있음

    /* 손 모양: 검지 끝이 손목에서 얼마나 떨어졌는지 (편 손 vs 주먹). 손끝이 안 보이면 막지 않음 */
    const openOf = (wi, fi) => {
      const f = lm[fi];
      if (!f || (f.visibility ?? 1) < 0.3) return 1;
      return Math.hypot((f.x - lm[wi].x) * a, f.y - lm[wi].y) / sw;
    };

    const cx = (ls.x + rs.x) / 2;
    const cy = (ls.y + rs.y) / 2;
    // 엉덩이가 안 보이면(앉은 자세) 코 좌우 위치로 기울기를 근사
    const hx = hipsSeen ? (lh.x + rh.x) / 2 : lm[LM.NOSE].x * a;
    const rel = (p) => ({ X: (p.x - cx) / sw, Y: (p.y - cy) / sw });

    /* 손 모양(hand.js 결과): 손목에서 가장 가까운 손을 붙입니다. 못 읽었으면 null */
    const handFor = (wi) => {
      let best = null, bd = 0.15;
      for (const h of (lm.hands || [])) {
        const d = Math.hypot(h.wrist.x - lm[wi].x, h.wrist.y - lm[wi].y);
        if (d < bd) { bd = d; best = h; }
      }
      return best;
    };

    return {
      sw,
      lw: rel(pt(LM.LW)),     // 학생의 왼손목
      rw: rel(pt(LM.RW)),     // 학생의 오른손목
      nose: rel(pt(LM.NOSE)),
      le: rel(pt(LM.LE)),
      re: rel(pt(LM.RE)),
      lean: (cx - hx) / sw,   // + : 학생의 왼쪽, − : 학생의 오른쪽
      lo: openOf(LM.LW, 19),  // 왼손 편 정도 (검지 끝)
      ro: openOf(LM.RW, 20),  // 오른손 편 정도
      lh: handFor(LM.LW),     // 왼손 모양 (없으면 null)
      rh: handFor(LM.RW),     // 오른손 모양 (없으면 null)
      wristsVisible: (lm[LM.LW].visibility ?? 1) > 0.4 && (lm[LM.RW].visibility ?? 1) > 0.4
    };
  }

  /* 손 모양 보조 판정: 손 인식 결과(h)가 없으면 위치 판정만 씁니다 */
  const shapeAtLeast = (h, n) => !h || h.fingers >= n;   // 펴진 손가락 n개 이상
  const pointingOk = (h) => !h || h.index;              // 검지가 펴진 손 (코 터치용)
  const palmOpen = (h, openness) => (h ? h.fingers >= 2 : openness > TH.openHand);

  /* 정적 동작 판정 (한 프레임 기준). 시간 유지는 Tracker 가 담당합니다. */
  function test(id, a) {
    switch (id) {
      case 'bothHandsUp':                              // 두 손을 모아 위로 — 벌려서 올린 손은 제외
        const raise = TH.up * 0.55;                        // 손목이 어깨선보다 이만큼 위 (학생 기준 up 에 따라 같이 조절)
        return a.lw.Y < -raise && a.rw.Y < -raise &&
               a.lw.Y < a.le.Y - 0.15 && a.rw.Y < a.re.Y - 0.15 &&   // 손목이 팔꿈치보다 위 = 팔을 든 것
               Math.abs(a.lw.X - a.rw.X) < TH.upGap;
      case 'rightHandUp':                              // 학생의 오른손만 — 왼손은 내려져 있어야 함
        return a.rw.Y < -TH.up && a.lw.Y > -TH.down;
      case 'leftHandUp':                               // 학생의 왼손만
        return a.lw.Y < -TH.up && a.rw.Y > -TH.down;
      case 'armsSpread':                               // 왼손목은 학생 왼쪽 바깥(+X), 오른손목은 오른쪽 바깥(−X)
        return a.lw.X > TH.spreadX && a.rw.X < -TH.spreadX &&
               Math.abs(a.lw.Y) < TH.spreadY && Math.abs(a.rw.Y) < TH.spreadY &&
               shapeAtLeast(a.lh, 3) && shapeAtLeast(a.rh, 3);   // 펼친 손바닥
      case 'leanLeft':
        return a.lean > TH.lean;
      case 'leanRight':
        return a.lean < -TH.lean;
      case 'touchNose': {                              // 손목 한쪽이 코 근처에 닿음
        const d = (w) => Math.hypot(a.nose.X - w.X, a.nose.Y - w.Y);
        return (d(a.lw) < TH.noseTouch && a.lw.Y < TH.noseMaxY && pointingOk(a.lh)) ||
               (d(a.rw) < TH.noseTouch && a.rw.Y < TH.noseMaxY && pointingOk(a.rh));
      }
      case 'crossArms':                                // 팔짱: 두 손목이 가슴 중앙 근처에 모임
        return a.lw.Y > 0 && a.lw.Y < 1.1 && a.rw.Y > 0 && a.rw.Y < 1.1 &&
               Math.abs(a.lw.X) < 0.6 && Math.abs(a.rw.X) < 0.6 &&
               Math.abs(a.lw.X - a.rw.X) < 0.6;
      case 'handsOnHips':                              // 허리에 양손: 손목은 허리 높이, 팔꿈치는 바깥으로 벌어짐 (차렷과 구분)
        return a.lw.Y > 0.8 && a.lw.Y < 1.9 && a.rw.Y > 0.8 && a.rw.Y < 1.9 &&
               Math.abs(a.lw.X) > 0.3 && Math.abs(a.lw.X) < 0.95 &&
               Math.abs(a.rw.X) > 0.3 && Math.abs(a.rw.X) < 0.95 &&
               Math.abs(a.le.X) > 0.75 && Math.abs(a.re.X) > 0.75;
      case 'clap':                                     // 손뼉: 두 손목이 가슴 앞에서 가깝게 모임 (앉아서도 가능)
        return a.lw.Y > 0.2 && a.lw.Y < 1.2 && a.rw.Y > 0.2 && a.rw.Y < 1.2 &&
               Math.hypot(a.lw.X - a.rw.X, a.lw.Y - a.rw.Y) < 0.35;
      case 'heart':                                    // 두 손을 가슴 앞에서 가깝게 모음
        return a.lw.Y > TH.heartMinY && a.lw.Y < TH.heartMaxY &&
               a.rw.Y > TH.heartMinY && a.rw.Y < TH.heartMaxY &&
               Math.hypot(a.lw.X - a.rw.X, a.lw.Y - a.rw.Y) < TH.heartClose &&
               shapeAtLeast(a.lh, 1) && shapeAtLeast(a.rh, 1);   // 주먹이 아닌 손 (가슴 하트)
      default:
        return false;
    }
  }

  /* 지금 취하고 있는 정적 동작 목록 (잘못된 동작 안내용) */
  function detectAny(a) {
    return STATIC_IDS.filter(id => test(id, a));
  }

  /* ----- Tracker: 동작을 일정 시간 유지하거나 반복해야 성공 처리 ----- */
  class Tracker {
    constructor(id) {
      this.id = id;
      this.def = (CMA.GESTURE_DEFS && CMA.GESTURE_DEFS[id]) || {};
      this.reset();
    }

    reset() {
      this.since = null;    // 동작이 시작된 시각 (null = 아직 시작 안 함)
      this.lastOn = 0;      // 마지막으로 동작이 인식된 시각
      this.progress = 0;
      this.done = false;
      // 흔들기 전용
      this.swings = 0;
      this.dir = 0;
      this.ext = null;
      this.lastRev = 0;
    }

    /* 매 프레임 호출. 반환: { progress 0~1, done, active } */
    update(a, now) {
      if (this.done) return { progress: 1, done: true, active: true };
      if (this.id === 'wave') return this._wave(a, now);

      const on = test(this.id, a);
      if (on) {
        if (this.since === null) this.since = now;
        this.lastOn = now;
      } else if (this.since !== null && now - this.lastOn > TH.graceMs) {
        this.since = null;  // 유예 시간을 넘기면 다시 처음부터
      }

      const held = this.since !== null ? now - this.since : 0;
      this.progress = Math.min(1, held / (this.def.holdMs || 900));
      if (on && this.progress >= 1) this.done = true;  // 동작이 실제로 켜져 있을 때만 성공 (유예 프레임에서 성공되지 않게)
      return { progress: this.progress, done: this.done, active: on };
    }

    /* 양손 흔들기: 손목의 좌우 방향 전환(반전)을 세어 여러 번 움직였는지 확인 */
    _wave(a, now) {
      const need = this.def.swings || 4;
      const armsUp = a.lw.Y < -0.1 && a.rw.Y < -0.1 && palmOpen(a.lh, a.lo) && palmOpen(a.rh, a.ro);

      if (!armsUp) {
        if (now - this.lastOn > 400) { this.swings = 0; this.dir = 0; this.ext = null; }
        return { progress: this.swings / need, done: false, active: false };
      }
      this.lastOn = now;

      if (this.swings > 0 && now - this.lastRev > TH.waveIdleMs) {
        this.swings = 0; this.dir = 0; this.ext = null;
      }

      const x = (a.lw.X + a.rw.X) / 2;
      if (this.ext === null) {
        this.ext = x;
      } else if (this.dir === 0) {
        if (x - this.ext > TH.waveAmp) { this.dir = 1; this.ext = x; }
        else if (this.ext - x > TH.waveAmp) { this.dir = -1; this.ext = x; }
      } else if (this.dir === 1) {
        if (x > this.ext) this.ext = x;
        else if (this.ext - x > TH.waveAmp) { this._rev(now); this.dir = -1; this.ext = x; }
      } else {
        if (x < this.ext) this.ext = x;
        else if (x - this.ext > TH.waveAmp) { this._rev(now); this.dir = 1; this.ext = x; }
      }

      this.progress = Math.min(1, this.swings / need);
      if (this.swings >= need) this.done = true;
      return { progress: this.progress, done: this.done, active: true };
    }

    _rev(now) {
      this.swings += 1;
      this.lastRev = now;
    }
  }

  /* 학생별 기준 적용: 기본값 위에 학생 측정값을 덮어씁니다. null 이면 기본값으로 되돌림 */
  const DEFAULT_TH = Object.assign({}, TH);
  function setProfile(p) { Object.assign(TH, DEFAULT_TH, p || {}); }

  CMA.Motion = { LM, TH, STATIC_IDS, analyze, isBodyVisible, test, detectAny, Tracker, setProfile };
})(window.CMA = window.CMA || {});
