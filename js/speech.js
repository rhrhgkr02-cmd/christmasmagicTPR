/* ==========================================================================
   speech.js — 영어 주문 음성 (Web Speech API · speechSynthesis)
   · en-US 음성을 우선 선택합니다.
   · 음성을 지원하지 않거나 오류가 나도 게임이 멈추지 않도록
     효과음(WebAudio)과 예상 대기 시간으로 대체합니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const synth = ('speechSynthesis' in window) ? window.speechSynthesis : null;
  const HAS_UTTERANCE = 'SpeechSynthesisUtterance' in window;
  let voice = null;
  let audioCtx = null;

  function pickVoice() {
    if (!synth) return;
    const list = synth.getVoices() || [];
    voice =
      list.find(v => /^en-US/i.test(v.lang) && /Google|Samantha|Natural|Zira|David|Alex/i.test(v.name)) ||
      list.find(v => /^en-US/i.test(v.lang)) ||
      list.find(v => /^en/i.test(v.lang)) || null;
  }
  if (synth) {
    pickVoice();
    synth.onvoiceschanged = pickVoice;
  }

  /* 음성 대체: 짧은 마법 효과음 */
  function chime() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = audioCtx.currentTime;
      [659.25, 783.99, 987.77].forEach((freq, i) => {
        const t = t0 + i * 0.18;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.65);
      });
    } catch (e) {
      /* 오디오 장치가 없으면 조용히 넘어갑니다 (글자 안내는 그대로 표시) */
    }
  }

  /**
   * 영어 문장을 읽어 줍니다. 끝나면 resolve (성공 여부 true/false).
   * 음성이 실패해도 reject 하지 않아 게임 진행이 멈추지 않습니다.
   */
  function speak(text, opts) {
    const options = opts || {};
    return new Promise((resolve) => {
      const words = String(text).split(/\s+/).length;
      const estimate = Math.max(1600, words * 520 + 400);
      let finished = false;
      const finish = (ok) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(ok);
      };
      /* 안전장치: 브라우저가 onend를 주지 않아도 다음 단계로 넘어갑니다 */
      const timer = setTimeout(() => finish(false), estimate + 2000);

      if (!synth || !HAS_UTTERANCE) {
        chime();
        setTimeout(() => finish(false), 900);
        return;
      }
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        u.rate = options.rate || 0.85;
        u.pitch = 1.05;
        u.volume = 1;
        if (voice) u.voice = voice;
        u.onend = () => finish(true);
        u.onerror = () => { chime(); finish(false); };
        synth.speak(u);
      } catch (e) {
        chime();
        finish(false);
      }
    });
  }

  function cancel() {
    try { if (synth) synth.cancel(); } catch (e) { /* 무시 */ }
  }

  CMA.Speech = {
    speak,
    cancel,
    chime,
    get available() { return !!(synth && HAS_UTTERANCE); },
    get voiceName() { return voice ? voice.name : ''; }
  };
})(window.CMA = window.CMA || {});
