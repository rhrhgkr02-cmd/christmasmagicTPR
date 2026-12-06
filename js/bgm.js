/* ==========================================================================
   bgm.js — 배경음악 (무한 반복) + 오른쪽 위 볼륨 조절
   · 🔊 / 🔇 버튼: 소리 켜기·끄기 (끄기 상태도 기억)
   · 슬라이더: 볼륨 0~100%
   · 브라우저 정책상 자동 재생은 첫 클릭·키 입력 뒤에 시작됩니다.
   · 설정은 이 기기의 브라우저에 저장됩니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const KEY = 'cma-bgm-v1';
  const DEF = { on: true, vol: 0.35 };
  let cfg = load();
  let audio = null;
  const ui = {};

  function load() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY));
      if (r && typeof r === 'object') return Object.assign({}, DEF, r);
    } catch (e) { /* 저장 데이터가 깨졌으면 기본값 */ }
    return Object.assign({}, DEF);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 저장 불가 시 무시 */ }
  }

  function apply() {
    if (!audio) return;
    audio.loop = true;
    audio.volume = Math.min(1, Math.max(0, cfg.vol));
    audio.muted = !cfg.on;
  }

  function tryPlay() {
    if (!audio || !cfg.on) return;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { /* 아직 자동 재생이 막혀 있으면 다음 입력에서 다시 시도 */ });
  }

  function render() {
    const silent = !cfg.on || cfg.vol <= 0;
    ui.btn.textContent = silent ? '🔇' : '🔊';
    ui.btn.setAttribute('aria-pressed', String(!silent));
    ui.btn.setAttribute('aria-label', silent ? '배경음악 켜기' : '배경음악 끄기');
    ui.range.value = cfg.vol;
  }

  function init() {
    audio = document.getElementById('bgm');
    ui.btn = document.getElementById('bgm-btn');
    ui.range = document.getElementById('bgm-vol');
    if (!audio || !ui.btn || !ui.range) return;

    apply();
    render();
    tryPlay();
    // 자동 재생이 막혔을 때: 사용자가 처음 누르거나 키를 누르면 재생 시작
    const first = () => {
      tryPlay();
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
    };
    window.addEventListener('pointerdown', first);
    window.addEventListener('keydown', first);

    ui.btn.addEventListener('click', () => {
      cfg.on = !cfg.on;
      if (cfg.on && cfg.vol <= 0) cfg.vol = DEF.vol;
      apply(); render(); save();
      if (cfg.on) tryPlay();
    });
    ui.range.addEventListener('input', () => {
      cfg.vol = parseFloat(ui.range.value) || 0;
      cfg.on = cfg.vol > 0;
      apply(); render(); save();
      if (cfg.on) tryPlay();
    });
    audio.addEventListener('error', () => {
      ui.btn.disabled = true; ui.range.disabled = true;
      ui.btn.title = '배경음악을 불러오지 못했어요';
    });
  }

  CMA.BGM = { init };
})(window.CMA = window.CMA || {});
