/* ==========================================================================
   scene.js — 미션별 마법 장면 (SVG)
   · 주문 성공(data-step)에 따라 장면이 실제로 변합니다.
     눈 마을 → 쌓이는 눈 / 루돌프 → 코 빛남 · 깡충 뜀 / 선물 → 떠오르고 이동 /
     트리 → 조명 순차 점등 / 마지막 → 문이 열리며 빛이 퍼짐
   · CSS 규칙은 style.css 의 "장면(SVG) 애니메이션" 항목에 있습니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const Scenes = {};
  const el = (name) => document.querySelector('#scene [data-scene="' + name + '"]');

  /* 현재 미션 장면만 보이게 */
  Scenes.show = function (name) {
    document.querySelectorAll('#scene .sc').forEach((g) => {
      g.classList.toggle('on', g.dataset.scene === name);
    });
  };

  /* 장면 초기화 (새 연습을 시작할 때) */
  Scenes.reset = function (name) {
    const g = el(name);
    if (!g) return;
    g.dataset.step = '0';
    g.style.setProperty('--p', '0');
  };

  /* 현재 단계 진행률 (0~1) — 기울임·들어올림 등 연속 동작을 장면에 반영 */
  Scenes.onProgress = function (name, step, stage, progress) {
    const g = el(name);
    if (!g) return;
    g.style.setProperty('--p', Math.max(0, Math.min(1, progress)).toFixed(3));
  };

  /* 단계 성공: 장면 상태를 한 단계 올리고 효과를 냅니다 */
  Scenes.onStepSuccess = function (name, step) {
    const g = el(name);
    if (!g) return;
    g.dataset.step = String(step + 1);
    g.style.setProperty('--p', '0');

    const fx = CMA.FX;
    const box = g.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;

    switch (name) {
      case 'snow':
        // 눈은 '눈의 마법'을 성공했을 때부터 내립니다 (첫 두 주문은 눈 없이 진행)
        if (step === 2) {
          fx.setSnow(2.4);
          fx.blizzard(3500);
        }
        break;
      case 'rudolph':
        fx.burst(cx, cy - 20, '#ff5a4a', 30);        // 코에서 빛이 퍼짐
        break;
      case 'gifts':
        fx.burst(cx + 60, cy, '#f3d88f', 26);
        break;
      case 'tree':
        fx.burst(cx, cy - 60, '#ffe08a', 34);        // 별 주변에서 반짝임
        break;
      case 'final':
        fx.setSnow(3);
        fx.blizzard(2500);
        fx.burst(cx, cy, '#f3d88f', 60);
        break;
      default:
        break;
    }
  };

  CMA.Scenes = Scenes;
})(window.CMA = window.CMA || {});
