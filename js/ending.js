/* ==========================================================================
   ending.js — 미션 클리어 엔딩: 카메라 화면 위에 미션 그림을 배경으로 깔고,
   사람은 배경 앞에 보이게 합니다.
   · 배경 그림 투명도 70% (나머지 30%으로 방이 비쳐 보임)
   · 사람 분리: MediaPipe 선택 분할 모델 (사람 부분만 앞에 그림)
   · 말풍선: 사람 머리 오른쪽 위에 "○○ 마법을 성공했다!"
   ========================================================================== */
(function (CMA) {
  'use strict';

  const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest';
  const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const BG_ALPHA = 0.7;          // 배경 그림 불투명도
  const BG_ALPHA_NOMASK = 0.4;   // 사람 분리를 못 했을 때는 사람이 덜 가리도록 낮춤

  let seg = null, segP = null, maskReady = false;
  let running = false, raf = 0, lastTs = 0, lastNose = null;
  let stage = null, sctx = null, video = null, bubble = null;
  const img = new Image();
  const pc = document.createElement('canvas'), pctx = pc.getContext('2d');
  const mc = document.createElement('canvas'), mctx = mc.getContext('2d');

  function loadSeg() {
    if (seg) return Promise.resolve(seg);
    if (!segP) {
      segP = (async () => {
        const vision = await import(BASE + '/vision_bundle.mjs');
        const fileset = await vision.FilesetResolver.forVisionTasks(BASE + '/wasm');
        let lastErr = null;
        for (const delegate of ['GPU', 'CPU']) {
          try {
            seg = await vision.ImageSegmenter.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: SEG_MODEL, delegate },
              runningMode: 'VIDEO', outputCategoryMask: true, outputConfidenceMasks: false
            });
            return seg;
          } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error('segmenter');
      })().catch((e) => { segP = null; throw e; });
    }
    return segP;
  }

  function cover(W, H, vw, vh) {
    const s = Math.max(W / vw, H / vh), w = vw * s, h = vh * s;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }

  function drawBg(W, H) {
    if (!(img.complete && img.naturalWidth)) return;
    const r = cover(W, H, img.naturalWidth, img.naturalHeight);
    sctx.globalAlpha = maskReady ? BG_ALPHA : BG_ALPHA_NOMASK;
    sctx.drawImage(img, r.x, r.y, r.w, r.h);
    sctx.globalAlpha = 1;
  }

  /* 사람 분리 마스크 한 장 갱신 (영상 모드는 타임스탬프가 늘 증가해야 함) */
  function segment() {
    if (!seg || !video || video.readyState < 2) return;
    let ts = performance.now();
    if (ts <= lastTs) ts = lastTs + 1;
    lastTs = ts;
    let res = null;
    try { res = seg.segmentForVideo(video, ts); } catch (e) { return; }
    const mask = res && res.categoryMask;
    if (!mask) return;
    const data = mask.getAsUint8Array(), mw = mask.width, mh = mask.height;
    if (mc.width !== mw || mc.height !== mh) { mc.width = mw; mc.height = mh; }
    /* 사람 값 판별: 화면 가운데(사람이 주로 있는 곳)와 모서리(배경) 값이 다르면 가운데가 사람.
       모델마다 0/1 의미가 달라서 고정 값이 아니라 위치로 판단합니다. */
    const centerVal = data[Math.floor(mh * 0.6) * mw + Math.floor(mw / 2)];
    const cornerVal = data[0];
    const personVal = centerVal !== cornerVal ? centerVal : null;
    const id = mctx.createImageData(mw, mh);
    for (let i = 0, n = mw * mh; i < n; i++) id.data[i * 4 + 3] = (personVal !== null && data[i] === personVal) ? 255 : 0;
    mctx.putImageData(id, 0, 0);
    if (mask.close) mask.close();
    maskReady = true;
  }

  /* 사람만 남긴 레이어 (거울 모드 그대로) */
  function personLayer(vw, vh) {
    if (pc.width !== vw || pc.height !== vh) { pc.width = vw; pc.height = vh; }
    pctx.clearRect(0, 0, vw, vh);
    pctx.save();
    pctx.translate(vw, 0); pctx.scale(-1, 1);
    pctx.drawImage(video, 0, 0, vw, vh);
    pctx.globalCompositeOperation = 'destination-in';
    pctx.drawImage(mc, 0, 0, vw, vh);
    pctx.restore();
  }

  function placeBubble(r, W, H) {
    const sx = r.x + (1 - lastNose.x) * r.w, sy = r.y + lastNose.y * r.h;
    const bw = bubble.offsetWidth || 260, bh = bubble.offsetHeight || 120;
    const left = Math.min(Math.max(8, sx + 0.1 * W), W - bw - 8);
    const top = Math.min(Math.max(8, sy - bh - 0.03 * H), H - bh - 8);
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
    bubble.style.right = 'auto';
  }

  function draw() {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    if (stage.width !== W) stage.width = W;
    if (stage.height !== H) stage.height = H;
    sctx.clearRect(0, 0, W, H);
    const vw = video && video.videoWidth, vh = video && video.videoHeight;
    if (!vw) { drawBg(W, H); return; }
    const r = cover(W, H, vw, vh);
    sctx.save();
    sctx.translate(W, 0); sctx.scale(-1, 1);
    sctx.drawImage(video, r.x, r.y, r.w, r.h);      // 실제 방 (거울 모드)
    sctx.restore();
    drawBg(W, H);                                     // 배경 그림
    segment();
    if (maskReady) {                                  // 사람은 배경 앞
      personLayer(vw, vh);
      sctx.drawImage(pc, r.x, r.y, r.w, r.h);
    }
    if (bubble) {
      if (lastNose) placeBubble(r, W, H);
      else { bubble.style.left = ''; bubble.style.top = ''; bubble.style.right = ''; }
    }
  }

  function loop() {
    if (!running) return;
    draw();
    raf = requestAnimationFrame(loop);
  }

  function start(opts) {
    stage = opts.canvas;
    sctx = stage.getContext('2d');
    video = opts.video;
    bubble = opts.bubble;
    img.src = opts.img;
    maskReady = false;
    if (!running) { running = true; loop(); }
    loadSeg().catch((e) => console.warn('[CMA] 사람 분리 모델을 못 불러왔어요', e));
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    maskReady = false;
    lastNose = null;
  }

  function onPose(lm) { lastNose = lm ? lm[0] : null; }

  CMA.Ending = { start, stop, onPose, running: () => running };
})(window.CMA = window.CMA || {});
