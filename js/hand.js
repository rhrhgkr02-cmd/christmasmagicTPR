/* ==========================================================================
   hand.js — 손 모양(손바닥·손가락) 인식: MediaPipe Hand Landmarker
   · 포즈 인식과 같은 라이브러리를 쓰고, 모델만 따로 받습니다 (영상은 전송하지 않음).
   · 속도 보호: 포즈 엔진(pose.js)이 손이 몸 위쪽에 있을 때만, 두 프레임에 한 번 호출합니다.
   · 손을 못 읽으면 위치 판정(gestures.js)만 쓰므로 실패해도 게임은 계속 돌아갑니다.
   · 느린 기기에서는 아래 enabled 를 false 로 바꾸면 손 모양 인식을 끌 수 있어요.
   ========================================================================== */
(function (CMA) {
  'use strict';

  const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  /* 손가락 [끝 마디, 가운데 마디] landmark 번호: 검지·중지·약지·새끼 */
  const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]];

  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

  const Hand = {
    enabled: false,          // 기본은 꺼 둠 (속도 우선). true 로 바꾸면 손 모양 인식을 켭니다
    _hl: null,
    _loading: null,

    isReady() { return this.enabled && !!this._hl; },

    /* 모델 로딩 (한 번만). 실패해도 예외를 밖으로 던지지 않도록 호출부에서 catch 합니다 */
    load() {
      if (!this.enabled) return Promise.resolve(null);   // 꺼져 있으면 모델을 받지 않음
      if (this._hl) return Promise.resolve(this._hl);
      if (!this._loading) {
        this._loading = (async () => {
          const vision = await import(BASE + '/vision_bundle.mjs');
          const fileset = await vision.FilesetResolver.forVisionTasks(BASE + '/wasm');
          for (const delegate of ['GPU', 'CPU']) {
            try {
              this._hl = await vision.HandLandmarker.createFromOptions(fileset, {
                baseOptions: { modelAssetPath: MODEL, delegate },
                runningMode: 'VIDEO',
                numHands: 2,
                minHandDetectionConfidence: 0.5,
                minHandPresenceConfidence: 0.5,
                minTrackingConfidence: 0.5
              });
              return this._hl;
            } catch (e) {
              console.warn('[CMA] 손 모델 로딩 실패 (' + delegate + ')', e);
            }
          }
          throw new Error('HAND_MODEL');
        })().catch((e) => { this._loading = null; throw e; });
      }
      return this._loading;
    },

    /* 손 한 개의 모양: 펴진 손가락 수(0~4), 검지가 펴졌는지, 손목 위치 */
    shapeOf(lm) {
      const w = lm[0];
      const flags = FINGERS.map(([tip, pip]) => dist(lm[tip], w) > dist(lm[pip], w) * 1.25);
      return {
        fingers: flags.filter(Boolean).length,
        index: flags[0],
        wrist: { x: w.x, y: w.y }
      };
    },

    /* 현재 프레임의 손 목록 (화면에 보이는 손마다 한 개씩) */
    detect(video, ts) {
      if (!this._hl) return [];
      const res = this._hl.detectForVideo(video, ts);
      return (res && res.landmarks ? res.landmarks : []).map((lm) => this.shapeOf(lm));
    }
  };

  CMA.Hand = Hand;
})(window.CMA = window.CMA || {});
