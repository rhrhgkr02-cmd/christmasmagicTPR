/* ==========================================================================
   students.js — 학생별 등록 · 동작 측정
   · 학생 목록은 이 기기의 브라우저 저장소(localStorage)에만 저장됩니다.
   · '동작 등록': 학생이 양손 올리기 · 양팔 벌리기 · 기울이기를 한 번씩 하면,
     그 학생의 팔 움직임 범위를 재서 판정 기준을 맞춥니다. 재지 못한 항목은 기본값을 씁니다.
   · 선택된 학생의 기준은 새로고침 후에도 자동으로 적용됩니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const KEY = 'cma-students-v1';
  const ACTIVE = 'cma-active-student-v1';

  /* 측정 순서: 각 동작을 차례로 잽니다 */
  const PHASES = [
    { key: 'raise',  title: '1 / 3 · 양손 올리기',  msg: '양손을 머리 위로 높이 올려 보세요',           ms: 3000 },
    { key: 'spread', title: '2 / 3 · 양팔 벌리기',  msg: '양팔을 옆으로 크게 벌려 보세요',               ms: 3000 },
    { key: 'lean',   title: '3 / 3 · 몸 기울이기',  msg: '몸을 왼쪽으로, 그다음 오른쪽으로 기울여 보세요', ms: 4000 }
  ];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let goScreen = () => {};
  let cal = null;   // 지금 측정 중인 학생 상태

  /* ----- 저장소 ----- */
  function list() {
    try {
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveList(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (e) { /* 저장 불가 기기 */ }
  }
  function get(id) { return list().find((s) => s.id === id) || null; }
  function activeId() {
    try { return localStorage.getItem(ACTIVE) || null; } catch (e) { return null; }
  }

  /* 측정값 → 판정 기준 (측정하지 않은 항목은 넣지 않아서 기본값이 유지됩니다) */
  function profileFrom(c) {
    const p = {};
    if (c.reach > 0.25) p.up = clamp(c.reach * 0.7, 0.3, 0.8);          // 손 올리기 기준
    if (c.spread > 0.45) p.spreadX = clamp(c.spread * 0.85, 0.5, 1.1);  // 팔 벌리기 기준
    if (c.lean > 0.08) p.lean = clamp(c.lean * 0.6, 0.07, 0.3);         // 기울이기 기준
    return p;
  }

  function applyActive() {
    const s = get(activeId());
    CMA.Motion.setProfile(s && s.cal ? profileFrom(s.cal) : null);
    return s;
  }

  function setActive(id) {
    try {
      if (id) localStorage.setItem(ACTIVE, id);
      else localStorage.removeItem(ACTIVE);
    } catch (e) { /* 무시 */ }
    applyActive();
  }

  function addStudent(name) {
    const n = (name || '').trim().slice(0, 12);
    if (!n) return null;
    const arr = list();
    const s = { id: 's' + Date.now().toString(36), name: n, cal: null };
    arr.push(s);
    saveList(arr);
    return s;
  }

  function removeStudent(id) {
    saveList(list().filter((s) => s.id !== id));
    if (activeId() === id) setActive(null);
    render();
  }

  function updateStudent(id, patch) {
    const arr = list();
    const s = arr.find((x) => x.id === id);
    if (!s) return;
    Object.assign(s, patch);
    saveList(arr);
  }

  /* ----- 화면: 학생 목록 · 허브 표시 ----- */
  function render() {
    const box = $('#stu-list');
    const arr = list();
    const act = activeId();
    if (box) {
      box.innerHTML = arr.length
        ? arr.map((s) => (
          '<div class="stu-row' + (s.id === act ? ' on' : '') + '">' +
            '<div class="stu-name">' + esc(s.name) +
              ' <span class="chip">' + (s.cal ? '등록됨' : '미등록') + '</span>' +
              (s.id === act ? ' <span class="chip">지금 선택</span>' : '') +
            '</div>' +
            '<div class="stu-btns">' +
              '<button class="btn btn-sm" data-act="pick" data-id="' + s.id + '">이 학생으로</button>' +
              '<button class="btn btn-gold btn-sm" data-act="calib" data-id="' + s.id + '">동작 등록</button>' +
              '<button class="btn btn-ghost btn-sm" data-act="del" data-id="' + s.id + '">삭제</button>' +
            '</div>' +
          '</div>'
        )).join('')
        : '<p class="muted">아직 등록된 학생이 없어요. 위에서 이름을 적고 추가해 주세요.</p>';
    }
    const hub = $('#hub-student');
    if (hub) {
      const s = get(act);
      hub.textContent = s
        ? '지금 학생: ' + s.name + (s.cal ? '' : ' (미등록 · 기본 기준)')
        : '학생을 고르지 않았어요 · 기본 기준으로 인식해요';
    }
  }

  /* ----- 동작 등록(측정) ----- */
  function setText(sel, text) { const el = $(sel); if (el) el.textContent = text; }
  function setBar(pct) { const el = $('#k-bar'); if (el) el.style.width = Math.round(pct * 100) + '%'; }

  function openCalib(id) {
    const s = get(id);
    if (!s) return;
    cal = { id, idx: -1, phaseStart: null, reach: 0, spread: 0, lean: 0, done: false };
    setText('#k-title', s.name + ' 학생 · 동작 등록');
    setText('#k-msg', '측정 시작을 누르면 세 가지 동작을 차례로 재요');
    setText('#k-count', '');
    setBar(0);
    const btn = $('#k-start');
    if (btn) { btn.textContent = '측정 시작'; btn.disabled = false; }
    goScreen('scr-calib');
  }

  function startCalib() {
    if (!cal || cal.done || cal.idx >= 0) return;
    cal.idx = 0;
    cal.phaseStart = null;
    const btn = $('#k-start');
    if (btn) { btn.textContent = '측정 중…'; btn.disabled = true; }
  }

  function finishCalib() {
    cal.done = true;
    updateStudent(cal.id, { cal: { reach: cal.reach, spread: cal.spread, lean: cal.lean } });
    setActive(cal.id);
    setText('#k-kicker', 'DONE · 등록 완료');
    setText('#k-msg', '등록 완료! 이제 이 학생의 기준으로 인식해요.');
    setText('#k-count', '✓');
    setBar(1);
    const btn = $('#k-start');
    if (btn) { btn.textContent = '학생 목록으로'; btn.disabled = false; }
  }

  /* 매 프레임: 포즈 결과로 현재 동작의 최댓값을 모읍니다 */
  function calibTick(lm, now, aspect) {
    if (!cal || cal.done) return;
    if (cal.idx < 0) return;
    const ph = PHASES[cal.idx];
    const a = lm ? CMA.Motion.analyze(lm, aspect) : null;
    if (!a) { setText('#k-msg', '카메라에 상체가 보이도록 서 주세요'); return; }

    if (cal.phaseStart === null) cal.phaseStart = now;
    const t = now - cal.phaseStart;
    setText('#k-kicker', 'CALIBRATION · ' + ph.title);
    setText('#k-msg', ph.msg);
    setText('#k-count', String(Math.max(0, Math.ceil((ph.ms - t) / 1000))));
    setBar((cal.idx + Math.min(1, t / ph.ms)) / PHASES.length);

    if (ph.key === 'raise') cal.reach = Math.max(cal.reach, -(a.lw.Y + a.rw.Y) / 2);
    if (ph.key === 'spread') cal.spread = Math.max(cal.spread, (a.lw.X - a.rw.X) / 2);
    if (ph.key === 'lean') cal.lean = Math.max(cal.lean, Math.abs(a.lean));

    if (t >= ph.ms) {
      cal.idx += 1;
      cal.phaseStart = null;
      if (cal.idx >= PHASES.length) finishCalib();
    }
  }

  /* ----- 이벤트 연결 (앱 시작 때 한 번) ----- */
  function init(opts) {
    goScreen = (opts && opts.go) || goScreen;
    applyActive();

    const add = $('#stu-add');
    const name = $('#stu-name');
    if (add && name) {
      const doAdd = () => {
        const s = addStudent(name.value);
        if (s) { name.value = ''; render(); }
      };
      add.addEventListener('click', doAdd);
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
    }

    const box = $('#stu-list');
    if (box) {
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const id = b.dataset.id;
        if (b.dataset.act === 'pick') { setActive(id); render(); }
        if (b.dataset.act === 'calib') openCalib(id);
        if (b.dataset.act === 'del') removeStudent(id);
      });
    }

    const k = $('#k-start');
    if (k) {
      k.addEventListener('click', () => {
        if (cal && cal.done) { goScreen('scr-students'); return; }
        startCalib();
      });
    }
    render();
  }

  CMA.Students = { init, render, applyActive, calibTick, openCalib };
})(window.CMA = window.CMA || {});
