/* ==========================================================================
   pose.js — MediaPipe Pose Landmarker 엔진 + 웹캠 관리
   · 라이브러리와 모델은 CDN에서 불러옵니다 (영상/신체 데이터는 전송하지 않음).
   · GPU 실패 시 CPU로 자동 전환합니다.
   · 약 15fps로 분석해 저사양 기기에서도 부드럽게 동작하도록 합니다.
   · 오류는 코드(LIB, MODEL, PERM, NOCAM, BUSY, INSECURE)로 구분해 사용자에게 안내합니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  /* 공식 Pose Landmarker 웹 문서의 예제와 동일하게 @latest 사용.
     (버전을 고정하려면 'latest'를 특정 버전 번호로 바꾸세요.) */
  const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest';

  /* 공식 문서에 안내된 float16 모델 (Lite: 빠름 / Full: 정확도 균형 / Heavy: 가장 정확, 저사양에서는 느림) */
  const MODELS = {
    full: 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task',
    lite: 'https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite/resolve/main/pose_landmarker_lite.task'
  };
  /* 기본은 Full(아이들의 빠른 동작에 더 안정적). 실패하거나 느린 기기면 Lite로 자동 전환 */
  const MODEL_ORDER = ['full', 'lite'];

  function fail(code, message) {
    const err = new Error(message);
    err.code = code;
    return err;
  }

  const Pose = {
    _lm: null,
    _loading: null,
    _video: null,
    _stream: null,
    _raf: 0,
    _last: 0,
    _errors: 0,
    _running: false,
    _hn: 0,                  // 손 인식 호출 카운터 (두 프레임에 한 번)
    _hands: [],
    _handsAt: 0,
    _smooth: null,
    _handlers: [],
    _errorHandlers: [],
    interval: 66,            // ms (약 15fps)

    onResult(fn) { this._handlers.push(fn); },
    onError(fn) { this._errorHandlers.push(fn); },
    isRunning() { return this._running; },

    /* 1) 라이브러리 + 모델 로딩 (한 번만) */
    load() {
      if (this._lm) return Promise.resolve(this._lm);
      if (!this._loading) {
        this._loading = this._create().catch((e) => {
          this._loading = null;
          throw e;
        });
      }
      return this._loading;
    },

    async _create() {
      let vision;
      try {
        vision = await import(BASE + '/vision_bundle.mjs');
      } catch (e) {
        throw fail('LIB', 'MediaPipe 라이브러리 로딩 실패');
      }

      let fileset;
      try {
        fileset = await vision.FilesetResolver.forVisionTasks(BASE + '/wasm');
      } catch (e) {
        throw fail('LIB', 'MediaPipe 실행 파일(WASM) 로딩 실패');
      }

      /* 모델 → 가속기(GPU→CPU) 순서로 시도. 모두 실패하면 MODEL 오류 */
      for (const name of MODEL_ORDER) {
        for (const delegate of ['GPU', 'CPU']) {
          try {
            this._lm = await vision.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODELS[name], delegate },
              runningMode: 'VIDEO',
              numPoses: 1,
              minPoseDetectionConfidence: 0.5,
              minPosePresenceConfidence: 0.5,
              minTrackingConfidence: 0.5
            });
            this.modelName = name + ' / ' + delegate;
            console.info('[CMA] 포즈 모델:', this.modelName);
            return this._lm;
          } catch (e) {
            console.warn('[CMA] 모델 로딩 실패 (' + name + ', ' + delegate + ')', e);
          }
        }
      }
      throw fail('MODEL', '포즈 모델 로딩 실패');
    },

    /* 2) 카메라 시작: 권한 요청 → 영상 연결 */
    async startCamera(video) {
      if (!window.isSecureContext) {
        throw fail('INSECURE', 'HTTPS 또는 localhost에서만 카메라를 사용할 수 있어요');
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw fail('NOCAM', '이 브라우저는 카메라 기능을 지원하지 않아요');
      }

      this.stopCamera();

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
      } catch (e) {
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw fail('PERM', '카메라 권한이 거부됨');
        if (e && e.name === 'NotReadableError') throw fail('BUSY', '카메라를 다른 앱이 사용 중');
        throw fail('NOCAM', '카메라를 찾을 수 없음');
      }

      this._stream = stream;
      video.muted = true;
      video.setAttribute('playsinline', '');
      video.srcObject = stream;
      await video.play().catch(() => { /* 자동재생 차단 시에도 아래에서 대기 */ });
      if (video.readyState < 2) {
        await new Promise((resolve) => {
          video.onloadeddata = () => resolve();
          setTimeout(resolve, 3000);
        });
      }
      this._video = video;
      if (CMA.Hand) CMA.Hand.load().catch(() => { /* 손 모델이 없어도 위치 판정으로 계속 */ });
    },

    stopCamera() {
      if (this._stream) this._stream.getTracks().forEach(t => t.stop());
      this._stream = null;
      this._video = null;
      this.stop();
    },

    /* 3) 분석 루프 시작 */
    start() {
      if (this._running) return;
      this._running = true;
      this._errors = 0;
      this._smooth = null;
      this._raf = requestAnimationFrame((t) => this._tick(t));
    },

    stop() {
      this._running = false;
      cancelAnimationFrame(this._raf);
      this._smooth = null;
    },

    _tick(now) {
      if (!this._running) return;
      this._raf = requestAnimationFrame((t) => this._tick(t));

      const v = this._video;
      if (!v || v.readyState < 2 || !this._lm) return;
      if (now - this._last < this.interval) return;   // 프레임 속도 제한
      this._last = now;

      let lm = null;
      try {
        const res = this._lm.detectForVideo(v, performance.now());
        lm = (res && res.landmarks && res.landmarks[0]) ? this._smoothLm(res.landmarks[0]) : null;
        this._errors = 0;
      } catch (e) {
        if (++this._errors > 30) {
          this.stop();
          this._errorHandlers.forEach(fn => fn(fail('MODEL', '모션 인식이 멈췄어요')));
        }
        return;
      }

      /* 손 모양: 손목이 허리보다 위에 있을 때만, 두 프레임에 한 번 (속도 보호) */
      if (lm && CMA.Hand && CMA.Hand.isReady()) {
        const handsUp = [15, 16].some(i => lm[i].y < lm[23].y + 0.05);
        if (handsUp && (++this._hn % 2 === 0)) {
          try { this._hands = CMA.Hand.detect(v, performance.now()); this._handsAt = now; }
          catch (e) { /* 손 인식 실패는 무시 */ }
        }
        lm.hands = (now - this._handsAt < 400) ? this._hands : [];
      }

      const aspect = (v.videoWidth && v.videoHeight) ? v.videoWidth / v.videoHeight : 4 / 3;
      for (const fn of this._handlers) {
        try { fn(lm, now, aspect); } catch (e) { console.error('[CMA] 처리 오류', e); }
      }
    },

    /* 떨림 완화: 이전 프레임과 섞어 부드럽게 (지수 이동 평균) */
    _smoothLm(raw) {
      const out = raw.map(p => ({ x: p.x, y: p.y, visibility: p.visibility }));
      if (this._smooth && this._smooth.length === out.length) {
        for (let i = 0; i < out.length; i++) {
          const s = this._smooth[i];
          out[i].x = s.x * 0.45 + out[i].x * 0.55;
          out[i].y = s.y * 0.45 + out[i].y * 0.55;
        }
      }
      this._smooth = out.map(p => ({ x: p.x, y: p.y }));
      return out;
    }
  };

  CMA.Pose = Pose;
})(window.CMA = window.CMA || {});
