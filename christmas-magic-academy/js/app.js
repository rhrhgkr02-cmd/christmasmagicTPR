/* ==========================================================================
   app.js — 화면 흐름 · 게임 진행 · 도우미 · 포토 찬스 · 앨범 · 저장 · 키보드
   흐름: 인트로 → 모드 → 메인 → 미션 선택 → 카메라 확인 → 주문 학습(STEP 1)
         → 연습(STEP 2) → 마법 테스트(STEP 3) → 미션 성공 → 포토 찬스(5초)
         → 미션 목록 / 다음 미션 선택 → (모든 미션 완료) 마법의 문 → 선물 → 사진 앨범 → 엔딩
   ========================================================================== */
(function (CMA) {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const STORE_KEY = 'cma-progress-v1';
  const PHOTO_KEY = 'cma-photos-v1';
  const PHOTO_MAX = 12;
  const MISSIONS = () => CMA.MISSIONS;
  const GDEF = () => CMA.GESTURE_DEFS;
  const Motion = () => CMA.Motion;
  const FX = () => CMA.FX;
  const Pose = () => CMA.Pose;

  /* 카메라를 쓰는 화면 / 카메라를 끄지 않고 유지하는 화면 */
  const CAM_SCREENS = ['scr-camera', 'scr-game', 'scr-photo', 'scr-calib', 'scr-clear'];
  const KEEP_CAM = ['scr-camera', 'scr-learn', 'scr-game', 'scr-clear', 'scr-photo'];
  const CAM_VIDEO = { 'scr-camera': '#c-video', 'scr-game': '#g-video', 'scr-photo': '#p-video', 'scr-calib': '#k-video', 'scr-clear': '#cl-video' };

  const ERR_TEXT = {
    LIB: '모션 인식 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침 해 주세요. 교사용 수동 진행도 가능해요.',
    MODEL: '포즈 인식 모델을 불러오지 못했어요. 네트워크 상태를 확인하고 "카메라 다시 시도"를 눌러 주세요.',
    PERM: '카메라 권한이 거부되었어요. 주소창의 카메라 아이콘에서 "허용"으로 바꾼 뒤 "카메라 다시 시도"를 눌러 주세요.',
    NOCAM: '사용할 수 있는 카메라를 찾지 못했어요. 카메라가 연결되어 있는지 확인해 주세요.',
    BUSY: '카메라를 다른 앱이나 탭에서 사용 중이에요. 그 앱을 닫고 "카메라 다시 시도"를 눌러 주세요.',
    INSECURE: '카메라는 HTTPS 또는 localhost(예: http://localhost:8000)에서만 작동해요. 주소를 확인해 주세요.',
    UNKNOWN: '알 수 없는 오류가 발생했어요. 새로고침 후 다시 시도해 주세요. 게임은 계속 이용할 수 있어요.'
  };

  const BACK = {
    'scr-mode': 'scr-intro', 'scr-hub': 'scr-intro', 'scr-missions': 'scr-hub',
    'scr-camera': 'scr-missions', 'scr-learn': 'scr-missions', 'scr-game': 'scr-learn',
    'scr-clear': 'scr-missions', 'scr-photo': 'scr-missions', 'scr-door': 'scr-hub',
    'scr-gallery': 'scr-hub', 'scr-final': 'scr-hub', 'scr-students': 'scr-hub', 'scr-calib': 'scr-students'
  };

  /* 도우미(찻잔) 대사: [문장, 포즈] — 포즈는 img/mascot-<포즈>.png 와 대응
     hello(안녕!) · question(?!) · good(좋아!) · show(이렇게 해요!) · wait(잠깐만요!) · cheer(화이팅!) */
  const MASCOT = {
    'scr-intro': [['안녕! 나는 찻잔 도우미야. 마법학교에 온 걸 환영해!', 'hello'], ['나를 클릭하면 언제든 말을 걸 수 있어!', 'show']],
    'scr-mode': [['교실이라면 CLASSROOM, 혼자라면 PERSONAL을 골라 주세요.', 'question']],
    'scr-hub': [['미션을 하나씩 되살려 볼까요?', 'cheer']],
    'scr-missions': [['1번 눈의 마법부터 시작해 볼까요?', 'show']],
    'scr-camera': [['몸 전체가 보이도록 서 주세요. 준비되면 알려 줄게요!', 'question']],
    'scr-learn': [['주문을 잘 들어 봐요. 몇 번이고 다시 들을 수 있어요.', 'show']],
    'scr-game': [['잠깐만요! 주문을 듣고 몸으로 답해 보세요.', 'wait']],
    'scr-clear': [['정말 잘했어요! 이번 마법을 기념해요.', 'good']],
    'scr-photo': [['멋진 포즈를 취해 보세요! 10초 뒤에 찰칵!', 'cheer']],
    'scr-door': [],
    'scr-gallery': [['와! 우리가 모은 마법 사진이에요.', 'good']],
    'scr-final': [['크리스마스를 구했어요! 정말 대단해요!', 'cheer']]
  };

  /* 엔딩 카드 장면 (미션별 원본 일러스트, 빈티지 엽서 느낌) */
  const CLEAR_ART = {
    snow: '<defs><linearGradient id="ca-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14285a"/><stop offset="1" stop-color="#3a5a95"/></linearGradient></defs>' +
      '<rect width="400" height="300" fill="url(#ca-s)"/><circle cx="330" cy="58" r="22" fill="#f6e7b5"/>' +
      '<g fill="#fff" opacity=".85"><circle cx="60" cy="40" r="3"/><circle cx="140" cy="70" r="2.5"/><circle cx="210" cy="30" r="3"/><circle cx="260" cy="110" r="2"/><circle cx="90" cy="130" r="2.5"/><circle cx="370" cy="150" r="2.5"/><circle cx="30" cy="170" r="2"/><circle cx="180" cy="160" r="3"/></g>' +
      '<path d="M0 230 Q200 210 400 230 V300 H0Z" fill="#eef4ff"/>' +
      '<path d="M40 230 V180 L70 150 L100 180 V230Z M120 230 V170 L160 130 L200 170 V230Z M230 230 V185 L265 152 L300 185 V230Z" fill="#1d2f5e" stroke="#6d86bd" stroke-width="2"/>' +
      '<rect x="60" y="195" width="10" height="12" fill="#ffb75e"/><rect x="138" y="190" width="10" height="12" fill="#ffb75e"/><rect x="248" y="200" width="10" height="12" fill="#ffb75e"/>',
    rudolph: '<defs><radialGradient id="ca-r" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff7a6a"/><stop offset="1" stop-color="#ff7a6a" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="400" height="300" fill="#1b2d5c"/><circle cx="200" cy="165" r="110" fill="url(#ca-r)"/>' +
      '<path d="M140 110 Q120 70 92 58 M140 110 Q142 80 120 66 M260 110 Q280 70 308 58 M260 110 Q258 80 280 66" stroke="#c9a46a" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="200" cy="170" rx="84" ry="72" fill="#9a6a3c"/><ellipse cx="200" cy="196" rx="48" ry="32" fill="#c9a07a"/>' +
      '<circle cx="168" cy="152" r="9" fill="#1a1020"/><circle cx="232" cy="152" r="9" fill="#1a1020"/>' +
      '<circle cx="200" cy="186" r="17" fill="#ff3b2f"/><circle cx="195" cy="180" r="4" fill="#fff"/>' +
      '<path d="M140 240 Q200 258 260 240" stroke="#b3202a" stroke-width="10" fill="none" stroke-linecap="round"/>',
    gifts: '<defs><radialGradient id="ca-g" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="400" height="300" fill="#2a1d2e"/><rect width="400" height="300" fill="url(#ca-g)"/>' +
      '<g transform="translate(120 90) rotate(-10)"><rect x="-34" y="-30" width="68" height="60" rx="5" fill="#7a1f2e"/><rect x="-5" y="-30" width="10" height="60" fill="#d8b35b"/><rect x="-34" y="-6" width="68" height="10" fill="#d8b35b"/></g>' +
      '<g transform="translate(270 120) rotate(8)"><rect x="-28" y="-24" width="56" height="48" rx="5" fill="#1f5c46"/><rect x="-4" y="-24" width="8" height="48" fill="#f3d88f"/></g>' +
      '<g transform="translate(200 200)"><rect x="-44" y="-22" width="88" height="44" rx="5" fill="#d8b35b"/><rect x="-6" y="-22" width="12" height="44" fill="#7a1f2e"/></g>' +
      '<g fill="#f3d88f"><circle cx="60" cy="50" r="3"/><circle cx="330" cy="60" r="2.5"/><circle cx="190" cy="40" r="3"/><circle cx="350" cy="220" r="2.5"/><circle cx="50" cy="230" r="3"/></g>',
    tree: '<defs><radialGradient id="ca-t" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#2c5a48"/><stop offset="1" stop-color="#0c1d18"/></radialGradient></defs>' +
      '<rect width="400" height="300" fill="url(#ca-t)"/>' +
      '<polygon points="200,34 214,68 252,68 222,90 234,126 200,104 166,126 178,90 148,68 186,68" fill="#ffe08a"/>' +
      '<path d="M200 90 L270 230 H230 L300 280 H100 L170 230 H130 Z" fill="#0f3d2c" stroke="#1d5a40" stroke-width="2"/>' +
      '<rect x="188" y="280" width="24" height="16" fill="#5a3b22"/>' +
      '<g>' + [[200,130,'#ffd27a'],[178,168,'#e0443a'],[222,168,'#6fb8ff'],[200,206,'#ffd27a'],[158,232,'#e0443a'],[242,232,'#6fb8ff'],[200,250,'#ffd27a'],[140,268,'#9ed8a8'],[260,268,'#e0443a']].map(([x,y,c]) => '<circle cx="' + x + '" cy="' + y + '" r="6" fill="' + c + '"/>').join('') + '</g>',
    final: '<defs><radialGradient id="ca-f" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#fff1c0"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>' +
      '<rect width="400" height="300" fill="#0b1530"/><circle cx="200" cy="170" r="150" fill="url(#ca-f)" opacity=".8"/>' +
      '<rect x="128" y="70" width="144" height="210" rx="72" fill="#131d3d" stroke="#d8b35b" stroke-width="5"/>' +
      '<rect x="144" y="86" width="112" height="188" rx="60" fill="#ffd27a"/>' +
      '<rect x="144" y="86" width="56" height="188" rx="0" fill="#2a4a7a" transform="translate(-6 0)" opacity=".92"/>' +
      '<rect x="200" y="86" width="56" height="188" fill="#2a4a7a" transform="translate(6 0)" opacity=".92"/>' +
      '<g fill="#f3d88f"><circle cx="70" cy="110" r="3"/><circle cx="330" cy="120" r="3"/><circle cx="90" cy="230" r="2.5"/><circle cx="320" cy="240" r="2.5"/></g>'
  };

  const S = {
    screen: 'scr-intro',
    mode: null,
    progress: freshProgress(),
    photos: [],          // 찍은 사진 (개인 모드는 기기에 저장, 교실 모드는 이 화면이 열려 있는 동안만)
    cur: 0,              // 현재 미션 인덱스
    manual: false,       // 교사 수동 진행 여부
    camFailed: false,
    bodySince: 0,
    game: null,
    nextAction: null,
    camBusy: null,
    lastFirst: false,    // 방금 미션을 처음 완료했는지 (별 표시용)
    bubbleTimer: 0
  };

  /* 포토 찬스 상태 */
  const PH = { session: 0, timer: 0, count: 10, shot: null, fired: {}, live: false, review: false, nextLabel: '', fails: 0, err: '' };

  /* ----- 저장 ----- */
  function freshProgress() { return { completed: {}, stars: 0 }; }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p.completed === 'object') return { completed: p.completed, stars: p.stars | 0 };
      }
    } catch (e) { /* 손상된 저장 데이터는 무시 */ }
    return freshProgress();
  }

  function saveProgress() {
    if (S.mode !== 'personal') return;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.progress)); } catch (e) { /* 저장소 사용 불가 시 무시 */ }
  }

  function loadPhotos() {
    try {
      const raw = localStorage.getItem(PHOTO_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function savePhotos() {
    if (S.mode !== 'personal') return;
    try { localStorage.setItem(PHOTO_KEY, JSON.stringify(S.photos)); }
    catch (e) { toast('기기 저장 공간이 부족해 사진을 모두 저장하지 못했어요.', 4000); }
  }

  const doneCount = () => MISSIONS().filter(m => S.progress.completed[m.id]).length;
  const allDone = () => MISSIONS().every(m => S.progress.completed[m.id]);
  const labelOf = (id) => (GDEF()[id] && GDEF()[id].label) || id;
  const hintOf = (id) => (GDEF()[id] && GDEF()[id].hint) || '';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ----- 공통 UI ----- */
  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2800);
  }

  function setGuide(sel, msg) {
    const el = $(sel);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('show', !!msg);
  }

  function feedback(text, kind) {
    const el = $('#g-feedback');
    el.textContent = text;
    el.className = 'feedback' + (kind ? ' ' + kind : '');
  }

  function setMeter(p) {
    $('#g-meter').style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
  }

  /* ----- 도우미(찻잔) ----- */
  /* pose: hello · question · good · show · wait · cheer (사용자가 보낸 원본 그림에서 잘라 쓴 six poses) */
  function say(text, pose, ms) {
    const bubble = $('#m-bubble');
    bubble.textContent = text;
    bubble.classList.add('show');
    const img = $('#mascot-img');
    const next = 'img/mascot-' + (pose || 'hello') + '.png';
    if (img.getAttribute('src') !== next) img.setAttribute('src', next);
    clearTimeout(S.bubbleTimer);
    S.bubbleTimer = setTimeout(() => bubble.classList.remove('show'), ms || 4000);
  }

  function wiggle() {
    const m = $('#mascot');
    m.classList.remove('wiggle');
    void m.offsetWidth;
    m.classList.add('wiggle');
  }

  function mascotForScreen(id) {
    const list = MASCOT[id];
    if (!list || !list.length) return;
    const line = list[0];
    say(line[0], line[1], 4500);
  }

  function onMascotClick() {
    wiggle();
    if (S.screen === 'scr-game' && S.game && S.game.phase !== 'demo') {
      const g = S.game;
      const gid = g.mission.steps[g.step].gestures[g.stage];
      return say(labelOf(gid) + ' — ' + hintOf(gid), 'question', 5000);
    }
    const list = MASCOT[S.screen] || [['도움이 필요하면 언제든 불러 주세요!', 'hello']];
    if (!list.length) return;
    const idx = (S._mIdx = ((S._mIdx || 0) + 1)) % list.length;
    say(list[idx][0], list[idx][1], 4500);
  }

  /* ----- 화면 전환 ----- */
  function go(id) {
    if (S.screen === 'scr-photo' && id !== 'scr-photo') clearPhotoTimer();
    if (S.screen === 'scr-door' && id !== 'scr-door') clearTimeout(S.doorTimer);
    if (S.screen === 'scr-clear' && id !== 'scr-clear') CMA.Ending.stop();   // 클리어 배경은 포토 화면으로 넘어갈 때 끔

    S.screen = id;
    /* 마법 그리기 루프: 게임은 g-overlay, 포토 찬스는 p-overlay 에서만 켭니다 */
    CMA.Magic.stop();
    CMA.Magic.setHold(id === 'scr-photo');
    if (id === 'scr-game') CMA.Magic.start($('#g-overlay'));
    if (id === 'scr-photo') CMA.Magic.start($('#p-overlay'));
    if (id === 'scr-students' || id === 'scr-hub') CMA.Students.render();
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    /* 마법의 문 화면은 도우미 없이 문만 단독으로 보여 줍니다 */
    document.body.classList.toggle('hide-mascot', id === 'scr-door');
    if (id !== 'scr-game') S.game = null;
    if (id !== 'scr-game') CMA.Speech.cancel();

    /* 눈은 '눈의 마법' 성공 후 포토 찬스 동안만 이어서 내립니다 */
    if (!['scr-game', 'scr-photo', 'scr-final'].includes(id)) FX().setSnow(0);

    if (id === 'scr-hub') renderHub();
    if (id === 'scr-missions') renderMissions();
    if (id === 'scr-clear') renderClear();
    if (id === 'scr-gallery') renderGallery();
    if (id === 'scr-door') resetDoor();
    if (id === 'scr-photo') preparePhotoScreen();

    const demo = id === 'scr-game' && S.game && S.game.phase === 'demo';
    if (CAM_SCREENS.includes(id) && !demo) {
      if (Pose().isRunning()) bindVideo(activeVideo());
      else ensureCamera();
    } else if (!KEEP_CAM.includes(id) || demo) {
      Pose().stopCamera();
    }

    if (id === 'scr-photo') schedulePhoto();
    window.scrollTo(0, 0);
    mascotForScreen(id);
  }

  function setMode(mode) {
    S.mode = mode;
    document.body.classList.remove('mode-none', 'mode-classroom', 'mode-personal');
    document.body.classList.add('mode-' + mode);
    S.progress = mode === 'personal' ? loadProgress() : freshProgress();
    S.photos = mode === 'personal' ? loadPhotos() : [];
    go('scr-hub');
  }

  /* ----- 메인 허브 ----- */
  function renderHub() {
    const done = doneCount();
    const total = MISSIONS().length;
    $('#hub-mode').textContent = S.mode === 'classroom' ? 'CLASSROOM MODE' : 'PERSONAL MODE';
    $('#hub-desc').textContent = S.mode === 'classroom'
      ? '학생이 앞으로 나와 한 미션씩 도전하세요. 끝나면 "다음 학생"으로 초기화할 수 있어요.'
      : '진행 상황과 사진은 이 기기에만 저장돼요. 완료한 미션은 다시 플레이할 수 있어요.';
    $('#hub-bar').style.width = Math.round((done / total) * 100) + '%';
    $('#hub-count').textContent = done;
    $('#hub-stars').textContent = S.progress.stars;
    $('#btn-ending').disabled = done < total;
    $('#btn-reset').classList.toggle('hidden', S.mode !== 'classroom');
    $('#btn-album').classList.toggle('hidden', S.photos.length === 0);

    $('#hub-medals').innerHTML = MISSIONS().map((m, i) => {
      const isDone = !!S.progress.completed[m.id];
      return '<button class="medal' + (isDone ? ' done' : '') + '" data-mission="' + i + '">' +
        '<span class="medal-no">MISSION ' + m.no + '</span>' +
        '<span class="medal-glyph">' + m.glyph + '</span>' +
        '<span class="medal-name">' + m.titleKo + '</span>' +
        '</button>';
    }).join('');
  }

  /* ----- 미션 선택 ----- */
  function renderMissions() {
    $('#mission-list').innerHTML = MISSIONS().map((m, i) => {
      const isDone = !!S.progress.completed[m.id];
      return '<div class="mission-row">' +
        '<button class="panel mission-card' + (isDone ? ' done' : '') + '" data-mission="' + i + '">' +
        '<span class="mc-no">' + m.no + '</span>' +
        '<span class="mc-body"><strong>' + m.title + ' · ' + m.titleKo + '</strong>' +
        '<span class="muted">' + m.situation + '</span></span>' +
        '<span class="mc-state">' + (isDone ? '✦ 완료 · 다시 하기' : '도전하기 →') + '</span>' +
        '</button>' +
        '<button class="btn btn-ghost btn-sm" data-preview="' + i + '">미리보기</button>' +
        '</div>';
    }).join('');
  }

  /* 장면 미리보기: 카메라 없이 주문마다 마법 장면이 어떻게 바뀌는지 확인 (교사 준비용) */
  function startDemo(idx) {
    S.cur = idx;
    const m = MISSIONS()[idx];
    S.game = { phase: 'demo', mission: m, step: 0, stage: 0, trackers: [], busy: false, hintLevel: 0, lastNudge: 0, stepStart: 0 };
    $('#g-mission-title').textContent = m.no + '. ' + m.titleKo + ' (미리보기)';
    $('#g-steps').textContent = m.steps.length;
    $('#g-manual').classList.add('hidden');
    $('#g-next').classList.add('hidden');
    setGuide('#g-guide', '');
    CMA.Scenes.show(m.scene);
    CMA.Scenes.reset(m.scene);
    setMeter(0);
    go('scr-game');
    demoShowStep();
  }

  function demoShowStep() {
    const g = S.game;
    if (!g) return;
    const step = g.mission.steps[g.step];
    $('#g-step').textContent = g.step + 1;
    $('#g-kicker').textContent = 'PREVIEW · 장면 미리보기';
    $('#g-en').textContent = step.en;
    $('#g-ko').textContent = step.ko;
    $('#g-gesture').textContent = '이 주문의 동작: ' + step.gestures.map(labelOf).join(' → ');
    feedback('다음 버튼을 누르면 이 주문의 마법 효과가 나타나요.', '');
    setNext('이 주문의 마법 보기 →', demoPlay);
    CMA.Speech.speak(step.en);
  }

  function demoPlay() {
    const g = S.game;
    if (!g) return;
    const step = g.mission.steps[g.step];
    CMA.Scenes.onStepSuccess(g.mission.scene, g.step);
    CMA.Magic.stepFx(step);
    const box = $('#g-frame').getBoundingClientRect();
    FX().burst(window.innerWidth / 2, window.innerHeight / 2, '#f3d88f', 50);
    feedback('✦ ' + step.ko + ' — 마법이 발동했어요!', 'ok');
    if (g.step < g.mission.steps.length - 1) {
      g.step += 1;
      setTimeout(() => { if (S.game === g) demoShowStep(); }, 1400);
    } else {
      setNext('미션 목록으로 ←', () => go('scr-missions'));
    }
  }

  function openMission(idx) {
    S.cur = idx;
    S.game = null;
    S.bodySince = 0;
    $('#btn-cam-next').disabled = !S.manual;
    go('scr-camera');
  }

  function openLearn() {
    renderLearn();
    go('scr-learn');
  }

  /* ----- 카메라 ----- */
  function activeVideo() { return $(CAM_VIDEO[S.screen] || '#c-video'); }

  /* 이미 켜 둔 카메라 스트림을 현재 화면의 영상 요소에 연결 (카메라를 다시 켜지 않음) */
  function bindVideo(v) {
    const P = Pose();
    if (!v || !P._stream) return;
    if (v.srcObject !== P._stream) {
      v.srcObject = P._stream;
      v.muted = true;
      v.setAttribute('playsinline', '');
      v.play().catch(() => { /* 자동재생 차단 시 무시 */ });
    }
    P._video = v;
  }

  function ensureCamera() {
    if (Pose().isRunning()) { bindVideo(activeVideo()); return Promise.resolve(true); }
    if (S.camBusy) return S.camBusy;

    if (S.screen === 'scr-camera') $('#c-loading').classList.remove('hidden');
    if (S.screen === 'scr-game') {
      $('#g-loading').classList.remove('hidden');
      setGuide('#g-guide', '카메라를 준비하고 있어요…');
    }
    S.camBusy = (async () => {
      try {
        await Pose().load();
        await Pose().startCamera(activeVideo());
        Pose().start();
        bindVideo(activeVideo());
        setCamError(null);
        return true;
      } catch (err) {
        setCamError(err);
        return false;
      } finally {
        S.camBusy = null;
        $('#c-loading').classList.add('hidden');
        $('#g-loading').classList.add('hidden');
      }
    })();
    return S.camBusy;
  }

  function setCamError(err) {
    const box = $('#cam-error');
    S.camFailed = !!err;
    if (!err) {
      box.classList.add('hidden');
      $('#g-manual').classList.toggle('hidden', !S.manual);
      return;
    }
    console.warn('[CMA] 카메라/모션 인식 오류:', err.code, err.message);
    // 미리보기(iframe 안)에서는 카메라·외부 모델 접근이 막혀 있으므로 그 사실을 정확히 안내
    const inFrame = window.self !== window.top;
    if (inFrame && ['PERM', 'NOCAM', 'MODEL', 'LIB', 'INSECURE', 'BUSY'].indexOf(err.code) !== -1) {
      box.textContent = '이 미리보기에서는 카메라와 모션 인식을 쓸 수 없어요. 파일을 내려받아 브라우저에서 직접 실행하면 실제 동작 인식을 확인할 수 있어요. 지금은 「카메라 없이 교사 진행」으로 전체 흐름을 체험할 수 있어요.';
    } else {
      box.textContent = ERR_TEXT[err.code] || ERR_TEXT.UNKNOWN;
    }
    box.classList.remove('hidden');
    $('#g-manual').classList.remove('hidden');
    setGuide('#g-guide', '카메라를 사용할 수 없어요. 교사용 수동 통과로 계속할 수 있어요.');
  }

  function setChk(sel, ok) {
    const el = $(sel);
    if (el) el.classList.toggle('ok', !!ok);
  }

  /* 카메라 영상 위에 팔·어깨 연결선을 그립니다 (거울 표시에 맞춰 좌우 반전) */
  function drawOverlay(lm, prefix) {
    const cvs = $('#' + prefix + '-overlay');
    const frame = $('#' + prefix + '-frame');
    if (!cvs || !frame) return;
    const W = frame.clientWidth;
    const H = frame.clientHeight;
    if (cvs.width !== W) cvs.width = W;
    if (cvs.height !== H) cvs.height = H;
    const g = cvs.getContext('2d');
    g.clearRect(0, 0, W, H);
    if (!lm) return;

    const v = Pose()._video;
    if (!v || !v.videoWidth) return;
    const vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.max(W / vw, H / vh);          // object-fit: cover 와 같은 배율
    const ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
    const map = (p) => ({ x: W - (ox + p.x * vw * s), y: oy + p.y * vh * s });   // 거울 표시

    const bones = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24]];
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(243, 216, 143, 0.85)';
    bones.forEach(([a, b]) => {
      const pa = lm[a], pb = lm[b];
      if (!pa || !pb || (pa.visibility ?? 1) < 0.3 || (pb.visibility ?? 1) < 0.3) return;
      const A = map(pa), B = map(pb);
      g.beginPath();
      g.moveTo(A.x, A.y);
      g.lineTo(B.x, B.y);
      g.stroke();
    });
    g.fillStyle = '#fff4cf';
    [11, 12, 13, 14, 15, 16].forEach((i) => {
      const p = lm[i];
      if (!p || (p.visibility ?? 1) < 0.3) return;
      const P = map(p);
      g.beginPath();
      g.arc(P.x, P.y, 5, 0, Math.PI * 2);
      g.fill();
    });
  }

  /* 게임 화면: 카메라 위에 마법 오브젝트(마법봉·폭죽·빨간 코·별·떨어지는 것)를 갱신합니다 */
  function drawMagic(lm, now, aspect) {
    const cvs = $('#g-overlay');
    const frame = $('#g-frame');
    if (!cvs || !frame) return;
    const W = frame.clientWidth, H = frame.clientHeight;
    if (cvs.width !== W) cvs.width = W;
    if (cvs.height !== H) cvs.height = H;
    const g = S.game;
    const curStep = g && g.mission ? g.mission.steps[g.step] : null;
    CMA.Magic.setAllowed(curStep ? curStep.gestures : []);   // 이 단계의 동작만 마법으로 이어짐
    const v = Pose()._video;
    if (!v || !v.videoWidth || !lm) return CMA.Magic.update(null, now, aspect, null, W, H);
    const vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.max(W / vw, H / vh);
    const ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
    const map = (p) => ({ x: W - (ox + p.x * vw * s), y: oy + p.y * vh * s });   // 거울 표시
    CMA.Magic.update(lm, now, aspect, map, W, H);
  }

  /* 실시간 동작 미리보기: 지금 인식되고 있는 동작을 켜 줍니다 */
  let liveBuilt = false;
  function updateLiveList(a) {
    const list = $('#live-list');
    if (!list) return;
    if (!liveBuilt) {
      list.innerHTML = Motion().STATIC_IDS.map(id => '<li data-live="' + id + '">' + labelOf(id) + '</li>').join('');
      liveBuilt = true;
    }
    const on = a ? Motion().detectAny(a) : [];
    Motion().STATIC_IDS.forEach(id => {
      const li = list.querySelector('[data-live="' + id + '"]');
      if (li) li.classList.toggle('on', on.indexOf(id) !== -1);
    });
  }

  /* 포즈 결과를 받는 공통 입구 — 현재 화면에 따라 처리 */
  function onPose(lm, now, aspect) {
    if (S.screen === 'scr-camera') return camCheck(lm, now, aspect);
    if (S.screen === 'scr-clear') return CMA.Ending.onPose(lm);
    if (S.screen === 'scr-photo') return photoTick(lm, now, aspect);
    if (S.screen === 'scr-calib') return CMA.Students.calibTick(lm, now, aspect);
    if (S.screen === 'scr-game') {
      drawMagic(lm, now, aspect);
      return gameTick(lm, now, aspect);
    }
  }

  /* 카메라 확인 화면: 연결 · 전신 · 양손 상태 표시 */
  function camCheck(lm, now, aspect) {
    drawOverlay(lm, 'c');
    const ok = Motion().isBodyVisible(lm);
    updateLiveList(ok ? Motion().analyze(lm, aspect) : null);
    const camOn = Pose().isRunning();
    setChk('#chk-cam', camOn);
    setChk('#chk-body', ok);
    setChk('#chk-hands', !!lm && (lm[15].visibility ?? 1) > 0.4 && (lm[16].visibility ?? 1) > 0.4);

    /* 안내 항목은 참고용이다. 카메라만 연결되면 바로 시작할 수 있고, 마우스로도 누를 수 있다. */
    const ready = S.manual || camOn;
    $('#btn-cam-next').disabled = !ready;

    if (ok) setGuide('#c-guide', '');
    else if (lm) setGuide('#c-guide', '가능하면 어깨와 엉덩이가 보이게 서 주세요. 그대로 시작해도 돼요');
    else setGuide('#c-guide', '카메라에 사람이 보이지 않아도 교사 버튼으로 시작할 수 있어요');
  }

  /* ----- 주문 학습 (STEP 1) ----- */
  function renderLearn() {
    const m = MISSIONS()[S.cur];
    $('#learn-no').textContent = 'MISSION ' + m.no + ' · ' + m.title;
    $('#learn-title').textContent = m.titleKo;
    $('#learn-situation').textContent = m.situation;

    const notice = $('#learn-notice');
    notice.classList.toggle('hidden', CMA.Speech.available);
    notice.textContent = '이 브라우저는 음성을 지원하지 않아 효과음과 글자로 안내해요.';

    $('#learn-spells').innerHTML = m.steps.map((s, i) =>
      '<article class="panel spell-card">' +
        '<span class="spell-idx">' + (i + 1) + '</span>' +
        '<p class="spell-en">' + s.en + '</p>' +
        '<p class="spell-ko">' + s.ko + '</p>' +
        '<p class="spell-act">' + s.gestures.map(labelOf).join(' → ') + '</p>' +
        '<button class="btn btn-sm" data-speak="' + i + '">▶ 듣기</button>' +
      '</article>'
    ).join('');

    $('#learn-words').innerHTML = m.words.map(w =>
      '<span class="word-chip"><b>' + w.en + '</b>' + w.ko + '</span>'
    ).join('');
  }

  async function learnReplay(onlyIndex) {
    const m = MISSIONS()[S.cur];
    if (typeof onlyIndex === 'number') return CMA.Speech.speak(m.steps[onlyIndex].en);
    for (const s of m.steps) {
      await CMA.Speech.speak(s.en);
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  /* ----- 게임 (STEP 2 연습 · STEP 3 테스트) ----- */
  /* 테스트 단계는 동작 순서를 섞어서 학생이 순서를 외우지 못하게 합니다 */
  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function shuffledSteps(steps) {
    let out = shuffle(steps);
    for (let tries = 0; tries < 10 && out.every((s, i) => s === steps[i]); tries++) out = shuffle(steps);
    if (out.every((s, i) => s === steps[i])) out = steps.slice().reverse();
    return out;
  }

  function startGame(phase) {
    const base = MISSIONS()[S.cur];
    const m = phase === 'test' ? Object.assign({}, base, { steps: shuffledSteps(base.steps) }) : base;
    S.game = {
      phase,                  // 'practice' | 'test'
      mission: m,
      step: 0,
      stage: 0,               // 한 주문 안의 동작 순서 (여러 동작 주문 대응)
      trackers: [],
      busy: false,            // 음성 재생·성공 연출 중에는 판정 중지
      hintLevel: 0,           // 테스트 힌트 단계: 0 없음 · 1 동작 이름 · 2 영어 문장
      lastNudge: 0,
      stepStart: 0
    };

    CMA.Magic.reset();
    $('#g-mission-title').textContent = m.no + '. ' + m.titleKo;
    $('#g-steps').textContent = m.steps.length;
    CMA.Scenes.show(m.scene);
    CMA.Scenes.reset(m.scene);
    setMeter(0);
    $('#g-next').classList.add('hidden');
    go('scr-game');
    startStep();
  }

  function renderGameStep() {
    const g = S.game;
    if (!g) return;
    const step = g.mission.steps[g.step];
    const gid = step.gestures[g.stage];
    const practice = g.phase === 'practice';

    $('#g-step').textContent = g.step + 1;
    $('#g-kicker').textContent = practice ? 'STEP 2 · PRACTICE' : 'STEP 3 · MAGIC TEST';
    $('#g-en').textContent = (practice || g.hintLevel >= 2) ? step.en : '주문을 잘 듣고 몸으로 답해 보세요';
    $('#g-ko').textContent = practice ? step.ko : '';

    let line = '';
    if (practice) {
      line = labelOf(gid) + ' — ' + hintOf(gid);
    } else if (g.hintLevel >= 1) {
      line = labelOf(gid) + (g.hintLevel >= 2 ? ' · ' + hintOf(gid) : '');
    }
    $('#g-gesture').textContent = line;
    $('#g-hint').textContent = (!practice && g.hintLevel >= 2) ? '힌트 (최대)' : '힌트 (H)';
  }

  async function startStep() {
    const g = S.game;
    if (!g) return;
    const step = g.mission.steps[g.step];
    g.stage = 0;
    g.busy = true;
    g.hintLevel = g.phase === 'practice' ? 1 : 0;
    g.trackers = step.gestures.map(id => new (Motion().Tracker)(id));
    CMA.Magic.reset();                                        // 이전 단계의 효과(빨간 코 등) 정리
    renderGameStep();
    const demoImg = document.getElementById('g-demo');        // 연습: 오른쪽 위에 따라 할 동작 예시 / 테스트: 마법 창 표시
    const scenePip = document.getElementById('scene');       // 오른쪽 위 마법 창
    const practicing = g.phase === 'practice' && !!step.demo;
    if (demoImg) {
      if (practicing) { demoImg.src = 'img/demo/' + step.demo + '.png'; demoImg.classList.remove('hidden'); }
      else demoImg.classList.add('hidden');
    }
    if (scenePip) scenePip.classList.toggle('hidden', practicing);
    setMeter(0);
    feedback(g.phase === 'practice' ? '주문을 듣고 따라 해 보세요.' : '주문을 듣고 몸으로 답해 보세요.', '');
    if (g.phase === 'practice') say('이렇게 해요! ' + labelOf(step.gestures[0]), 'wait', 4200);

    await CMA.Speech.speak(step.en);
    if (S.game !== g) return;               // 그 사이 화면을 떠났다면 중단
    g.busy = false;
    g.stepStart = performance.now();
  }

  async function replay() {
    const g = S.game;
    if (!g || g.busy) return;
    g.busy = true;
    await CMA.Speech.speak(g.mission.steps[g.step].en);
    if (S.game !== g) return;
    g.busy = false;
    g.stepStart = performance.now();
  }

  function hint() {
    const g = S.game;
    if (!g || g.phase === 'demo') return;
    if (g.phase === 'practice') {
      const t = '힌트: ' + hintOf(g.mission.steps[g.step].gestures[g.stage]);
      feedback(t, 'warn');
      return say(t, 'show', 4500);
    }
    g.hintLevel = Math.min(2, g.hintLevel + 1);
    renderGameStep();
    feedback('힌트를 드렸어요. 동작 이름을 떠올려 몸으로 답해 보세요.', 'warn');
    say('잠깐만요! 힌트를 줄게요.', 'wait', 3500);
  }

  /* 매 프레임 게임 판정 */
  function gameTick(lm, now, aspect) {
    const g = S.game;
    if (!g || g.phase === 'demo') return;

    if (!Motion().isBodyVisible(lm)) {
      setGuide('#g-guide', lm ? '몸 전체가 보이도록 조금 뒤로 물러서 주세요' : '카메라에 사람이 보이지 않아요. 화면 가운데에 서 주세요');
      return;
    }
    setGuide('#g-guide', '');
    if (g.busy) return;

    const a = Motion().analyze(lm, aspect);
    if (!a) return;

    const tr = g.trackers[g.stage];
    const r = tr.update(a, now);
    setMeter(r.progress);
    CMA.Scenes.onProgress(g.mission.scene, g.step, g.stage, r.progress);

    if (r.done) return advanceStage();

    // 테스트 단계: 오래 맞히지 못하면 힌트를 단계적으로 드림
    if (g.phase === 'test' && g.stepStart) {
      const lvl = Math.min(2, Math.floor((now - g.stepStart) / 9000));
      if (lvl > g.hintLevel) {
        g.hintLevel = lvl;
        renderGameStep();
      }
    }

    // 다른 동작을 하고 있으면 부드럽게 안내 (3초 간격)
    if (!r.active && now - g.lastNudge > 3000) {
      const wrong = Motion().detectAny(a).filter(id => id !== tr.id);
      if (wrong.length) {
        g.lastNudge = now;
        const t = '지금은 「' + labelOf(wrong[0]) + '」 동작이에요. 목표는 「' + labelOf(tr.id) + '」이에요.';
        feedback(t, 'warn');
        say('잠깐만요! ' + labelOf(tr.id) + ' 동작을 해 보세요.', 'wait', 3000);
      }
    }
  }

  /* 한 동작 성공 → 같은 주문의 다음 동작 or 주문 성공 */
  function advanceStage() {
    const g = S.game;
    const step = g.mission.steps[g.step];
    g.stage += 1;
    if (g.stage < step.gestures.length) {
      feedback('좋아요! 다음 동작을 해 보세요.', 'ok');
      say('좋아! 다음 동작이에요.', 'good', 2500);
      setMeter(0);
      renderGameStep();
      return;
    }
    stepSuccess();
  }

  function stepSuccess() {
    const g = S.game;
    g.busy = true;
    const step = g.mission.steps[g.step];
    const isLast = g.step === g.mission.steps.length - 1;

    FX().burst(window.innerWidth * 0.5, window.innerHeight * 0.5, '#f3d88f', 60);
    CMA.Scenes.onStepSuccess(g.mission.scene, g.step);
    CMA.Magic.stepFx(step);
    feedback('✦ ' + step.ko + ' — 마법이 발동했어요!', 'ok');
    say('좋아! 마법이 발동했어요!', 'good', 2500);
    setMeter(1);

    setTimeout(() => {
      if (S.game !== g) return;
      if (!isLast) {
        g.step += 1;
        startStep();
      } else {
        phaseDone();
      }
    }, 1700);
  }

  function setNext(label, fn) {
    S.nextAction = fn;
    const btn = $('#g-next');
    btn.textContent = label;
    btn.classList.remove('hidden');
  }

  function phaseDone() {
    const g = S.game;
    if (g.phase === 'practice') {
      feedback('연습 완료! 이제 영어 주문만 듣고 몸으로 답해 보세요.', 'ok');
      say('연습 완료! 이제 진짜 시험이에요.', 'good', 3500);
      setNext('STEP 3 · MAGIC TEST 시작 →', () => startGame('test'));
    } else {
      completeMission();
    }
  }

  function manualPass() {
    if (!S.game || S.game.busy) return;
    if (!S.manual && !S.camFailed) return;     // 카메라가 있을 때는 수동 통과를 막음
    toast('교사 수동 통과: 이 동작을 성공으로 처리했어요.');
    advanceStage();
  }

  /* ----- 미션 완료 → 포토 찬스 ----- */
  function completeMission() {
    const m = MISSIONS()[S.cur];
    const first = !S.progress.completed[m.id];
    S.progress.completed[m.id] = true;
    if (first) S.progress.stars += 1;
    saveProgress();
    S.game = null;
    S.lastFirst = first;
    CMA.Speech.cancel();
    FX().burst(window.innerWidth / 2, window.innerHeight * 0.35, '#f3d88f', 80);
    CMA.Magic.celebrate(performance.now());
    setTimeout(() => { if (S.screen === 'scr-game' && !S.game) go('scr-clear'); }, 1600);
  }

  /* 미션 클리어 엔딩 카드: 미션 일러스트 + "○○ 마법을 성공적으로 했다!" */
  /* 미션 그림: img/ending-<미션>.jpg 가 있으면 그 그림을 쓰고, 없으면 기본 그림 카드를 씁니다 */
  function renderClear() {
    const m = MISSIONS()[S.cur];
    $('#clear-msg').textContent = m.short + ' 마법을 성공했다!';
    $('#clear-stars').textContent = '획득한 별 ✦ ' + S.progress.stars + ' / ' + MISSIONS().length;
    CMA.Ending.start({
      canvas: $('#cl-stage'),
      video: $('#cl-video'),
      bubble: $('#clear-bubble'),
      img: 'img/ending-' + m.id + '.jpg'
    });
  }

  /* 포토 찬스: 카운트다운 동안 이 미션의 동작을 하면 그 단계의 마법 장식이 몸에 붙음 */
  function photoTick(lm, now, aspect) {
    const cvs = $('#p-overlay'), frame = $('#p-frame');
    if (!cvs || !frame) return;
    const W = frame.clientWidth, H = frame.clientHeight;
    if (cvs.width !== W) cvs.width = W;
    if (cvs.height !== H) cvs.height = H;
    const m = MISSIONS()[S.cur];
    CMA.Magic.setAllowed(m.steps.reduce((acc, step) => acc.concat(step.gestures), []));
    const v = Pose()._video;
    if (!lm || !v || !v.videoWidth) return CMA.Magic.update(null, now, aspect, null, W, H);
    try {
    const vw = v.videoWidth, vh = v.videoHeight;
    const sc = Math.max(W / vw, H / vh), ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
    const map = (p) => ({ x: W - (ox + p.x * vw * sc), y: oy + p.y * vh * sc });
    CMA.Magic.update(lm, now, aspect, map, W, H);
    if (!PH.live) return;
    const a = Motion().analyze(lm, aspect);
    if (!a) return;
    m.steps.forEach((step, i) => {
      if (PH.fired[i]) return;
      if (step.gestures.some((g) => Motion().test(g, a))) {
        PH.fired[i] = true;
        CMA.Magic.stepFx(step);
      }
    });
    } catch (e) { console.error('[CMA] 포토 찬스 장식 오류', e); }
  }

  /* 다음 목적지: 다음 미션 → (모두 완료하면) 마법의 문 */
  function nextTarget() {
    const M = MISSIONS();
    if (S.cur < M.length - 1) return { type: 'mission', idx: S.cur + 1 };
    if (allDone()) return { type: 'door' };
    const idx = M.findIndex(m => !S.progress.completed[m.id]);
    return idx >= 0 ? { type: 'mission', idx } : { type: 'door' };
  }

  function goNext() {
    clearPhotoTimer();
    const t = nextTarget();
    if (t.type === 'door') return go('scr-door');
    openMission(t.idx);
  }

  /* ----- 포토 찬스: 5초 안에 포즈 → 자동 촬영 ----- */
  function preparePhotoScreen() {
    const m = MISSIONS()[S.cur];
    $('#p-title').textContent = m.no + '. ' + m.titleKo + ' 성공!';
    $('#p-stars').textContent = (S.lastFirst ? '✦ 별 1개를 얻었어요!  ' : '다시 완성했어요!  ') + '보상 · ' + m.reward;
    $('#p-preview').classList.add('hidden');
    $('#p-retake').classList.add('hidden');
    $('#p-count').classList.add('hidden');
    PH.shot = null;
    PH.review = false;
    PH.fails = 0;
    PH.fired = {};
    PH.live = false;
    CMA.Magic.reset();
    const t = nextTarget();
    PH.nextLabel = t.type === 'door'
      ? '마법의 문 열기 →'
      : '다음 미션 · ' + MISSIONS()[t.idx].titleKo + ' →';
    $('#p-next').textContent = PH.nextLabel;
    $('#p-retake').textContent = '다시 찍기';
  }

  function schedulePhoto() {
    const s = ++PH.session;
    const wait = Pose().isRunning() ? Promise.resolve() : (S.camBusy || Promise.resolve());
    wait.then(() => {
      if (S.screen === 'scr-photo' && PH.session === s) {
        bindVideo($('#p-video'));
        startPhotoCountdown();
      }
    });
  }

  function clearPhotoTimer() {
    clearInterval(PH.timer);
    PH.timer = 0;
  }

  function setPhotoStatus(t) {
    const el = $('#p-status');
    if (el) el.textContent = t;
  }

  function showCount(n) {
    const el = $('#p-count');
    el.textContent = String(n);
    el.classList.remove('hidden', 'pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }

  function startPhotoCountdown() {
    if (PH.review && PH.shot) return;          // 찍은 사진을 확인하는 중에는 자동으로 다시 찍지 않음
    clearPhotoTimer();
    const pv0 = $('#p-video');
    if (pv0) { bindVideo(pv0); if (pv0.paused) pv0.play().catch(() => {}); }
    $('#p-preview').classList.add('hidden');
    $('#p-retake').classList.add('hidden');
    if (!Pose().isRunning()) {
      $('#p-count').classList.add('hidden');
      setPhotoStatus('카메라가 꺼져 있어 이번 사진은 건너뛸게요. 다음 미션으로 넘어가 주세요.');
      return;
    }
    PH.count = 10;
    PH.fired = {};
    PH.live = true;
    setPhotoStatus('10초 뒤에 자동으로 찰칵! 미션 동작을 하면 마법 장식이 몸에 붙어요.');
    showCount(10);
    PH.timer = setInterval(() => {
      PH.count -= 1;
      if (PH.count > 0) return showCount(PH.count);
      clearPhotoTimer();
      shoot();
    }, 1000);
  }

  function shoot() {
    $('#p-count').classList.add('hidden');
    PH.live = false;
    const flash = $('#p-flash');
    flash.classList.remove('on');
    void flash.offsetWidth;
    flash.classList.add('on');

    let photo = null;
    PH.err = '';
    try { photo = capturePhoto(); }
    catch (e) { console.error('[CMA] 사진 저장 중 오류', e); PH.err = e && e.message ? e.message : String(e); }
    if (!photo) {
      PH.fails += 1;
      if (PH.fails >= 3) {
        // 계속 실패하면 무한히 세지 않고 멈춘 뒤 다시 찍기 버튼을 보여 줌
        PH.fails = 0;
        $('#p-retake').textContent = '다시 찍기';
        $('#p-retake').classList.remove('hidden');
        setPhotoStatus('사진을 찍지 못했어요 (' + (PH.err || '알 수 없는 이유') + '). 카메라를 확인하고 다시 찍기를 눌러 주세요.');
        return;
      }
      setPhotoStatus('카메라 화면을 준비하고 있어요. 잠시 후 다시 찍을게요. (' + (PH.err || '') + ')');
      toast('촬영 실패: ' + (PH.err || '알 수 없는 이유'));
      // 영상이 멈춰 있을 수 있으니 카메라를 같은 화면에 다시 연결하고 재생을 시도함
      const pv = $('#p-video');
      if (pv && Pose()._stream) { pv.srcObject = null; bindVideo(pv); pv.play().catch(() => {}); }
      setTimeout(() => { if (S.screen === 'scr-photo') startPhotoCountdown(); }, 1500);
      return;
    }
    PH.fails = 0;
    addPhoto(photo);
    PH.shot = photo.id;
    PH.review = true;
    const pv = $('#p-preview');
    pv.src = photo.src;
    pv.classList.remove('hidden');
    $('#p-retake').textContent = '다시 찍기 (지금 사진 삭제)';
    $('#p-retake').classList.remove('hidden');
    $('#p-next').textContent = '이 사진으로 넘어가기 →';
    setPhotoStatus('사진이 찍혔어요. 이 사진으로 넘어갈까요, 다시 찍을까요?');
    say('찰칵! 정말 멋져요!', 'good', 3000);
  }

  /* 현재 영상을 4:3 사진으로 잘라 JPEG로 만듭니다 (화면에 보이는 거울 모양 그대로) */
  /* 진단용: 촬영 실패 시 화면에 보여 줄 카메라 상태 */
  function videoInfo(v) {
    if (!v) return '(video 요소 없음)';
    const st = v.srcObject ? (v.srcObject.active ? '스트림 켜짐' : '스트림 꺼짐') : '스트림 없음';
    return '[' + v.videoWidth + 'x' + v.videoHeight + ', readyState ' + v.readyState + ', ' + (v.paused ? '일시정지' : '재생중') + ', ' + st + ', 화면 ' + (v.offsetWidth) + 'px]';
  }

  function capturePhoto() {
    const v = $('#p-video');
    if (!v || !v.videoWidth) { PH.err = '카메라 영상 없음 ' + videoInfo(v); return null; }
    const W = 480, H = 360;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');

    const vw = v.videoWidth, vh = v.videoHeight;
    let sw = vw, sh = vh;
    if (vw / vh > W / H) sw = vh * (W / H); else sh = vw / (W / H);
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2;

    /* 화면 영역(거울 모양)에서 이 4:3 부분이 어디인지 계산 */
    const frameRect = (fw, fh) => {
      const cs = Math.max(fw / vw, fh / vh);
      const ax = (fw - vw * cs) / 2, ay = (fh - vh * cs) / 2;
      return [ax + (vw - sx - sw) * cs, ay + sy * cs, sw * cs, sh * cs];
    };
    /* 각 층을 따로 감싸서, 한 층이 실패해도 사진은 찍히게 함 */
    const layer = (label, fn) => {
      try { fn(); return true; }
      catch (e) { console.error('[CMA] 사진 ' + label + ' 오류', e); PH.err = label + ' 오류: ' + (e && e.message ? e.message : e); g.setTransform(1, 0, 0, 1, 0, 0); return false; }
    };
    const drawCamera = () => {
      g.translate(W, 0);
      g.scale(-1, 1);
      g.drawImage(v, sx, sy, sw, sh, 0, 0, W, H);
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    layer('카메라', drawCamera);

    /* 몸에 붙은 마법 장식도 사진에 함께 담음 (화면 영역과 같은 위치) */
    const ov = $('#p-overlay');
    if (ov && ov.width && ov.height) layer('장식', () => g.drawImage(ov, ...frameRect(ov.width, ov.height), 0, 0, W, H));

    const m = MISSIONS()[S.cur];
    layer('문구', () => {
      g.fillStyle = 'rgba(8, 14, 34, 0.78)';
      g.fillRect(0, H - 42, W, 42);
      g.fillStyle = '#f3d88f';
      g.font = 'bold 18px sans-serif';
      g.textBaseline = 'middle';
      g.fillText('Christmas Magic Academy · ' + m.no + '. ' + m.title, 14, H - 21);
    });

    let src = '';
    try { src = c.toDataURL('image/jpeg', 0.86); }
    catch (e) { console.error('[CMA] 사진 저장 인코딩 오류', e); PH.err = '저장 오류: ' + (e && e.message ? e.message : e); return null; }

    return {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      no: m.no,
      title: m.title,
      time: new Date().toLocaleString('ko-KR'),
      src
    };
  }

  function addPhoto(photo) {
    S.photos.push(photo);
    while (S.photos.length > PHOTO_MAX) S.photos.shift();
    savePhotos();
  }

  function retakePhoto() {
    if (PH.shot) {
      S.photos = S.photos.filter(p => p.id !== PH.shot);
      savePhotos();
      PH.shot = null;
    }
    PH.review = false;
    CMA.Magic.reset();                              // 다시 찍을 때는 이전 장식을 지우고 새로 시작
    if (PH.nextLabel) $('#p-next').textContent = PH.nextLabel;
    startPhotoCountdown();
  }

  /* ----- 마법의 문 · 선물 ----- */
  /* 문 화면 진입 시 잠시 뒤 문이 저절로 열리고, 이어서 선물 버튼이 나타납니다 (엔딩 영상처럼) */
  function resetDoor() {
    clearTimeout(S.doorTimer);
    $('#scr-door').classList.remove('open');
    S.boxOpened = false;
    $('#gift-boxes').classList.add('hidden');
    $('#reveal').classList.add('hidden');
    $('#door-desc').textContent = '모든 미션을 마쳤어요. 마법의 문 너머에서 빛나는 선물이 기다리고 있어요.';
    S.doorTimer = setTimeout(openDoor, 1200);
  }

  function openDoor() {
    const d = $('#scr-door');
    if (S.screen !== 'scr-door' || d.classList.contains('open')) return;
    d.classList.add('open');
    CMA.Speech.speak('Merry Christmas!');
    S.doorTimer = setTimeout(() => {
      if (S.screen !== 'scr-door') return;
      $$('.gift-box').forEach((b) => { b.disabled = false; b.classList.remove('opening'); });
      $('#gift-boxes').classList.remove('hidden');
    }, 1800);
  }

  /* 선물 상자 하나를 고르면 흔들리다가 열리고, 짜잔! 사진이 나옵니다 */
  function openBox(box) {
    if (S.boxOpened) return;
    S.boxOpened = true;
    box.classList.add('opening');
    $$('.gift-box').forEach((b) => { if (b !== box) b.disabled = true; });
    setTimeout(() => {
      if (S.screen !== 'scr-door') return;
      FX().burst(window.innerWidth / 2, window.innerHeight * 0.45, '#f3d88f', 90);
      $('#gift-boxes').classList.add('hidden');
      $('#reveal').classList.remove('hidden');
      CMA.Speech.speak('Merry Christmas!');
    }, 800);
  }

  /* ----- 사진 앨범 · PNG 저장 ----- */
  function renderGallery() {
    const list = $('#gallery');
    if (!S.photos.length) {
      list.innerHTML = '<p class="muted" style="grid-column:1/-1">아직 모인 사진이 없어요. 미션을 완료하면 포토 찬스에서 사진을 찍을 수 있어요.</p>';
      $('#gallery-desc').textContent = '';
      return;
    }
    list.innerHTML = S.photos.map((p, i) =>
      '<figure class="photo-card">' +
        '<img src="' + p.src + '" alt="' + esc(p.no + '. ' + p.title) + ' 사진" />' +
        '<figcaption><span>' + esc(p.no + '. ' + p.title) + '</span>' +
        '<button class="btn btn-sm" data-save="' + i + '">PNG 저장</button></figcaption>' +
      '</figure>'
    ).join('');
    $('#gallery-desc').textContent = '사진 ' + S.photos.length + '장이 모였어요. 마음에 드는 사진은 PNG 파일로 저장할 수 있어요.';
  }

  function savePng(i) {
    const p = S.photos[i];
    if (!p) return;
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = 'cma-photo-' + (i + 1) + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast('PNG 파일로 저장했어요. 다운로드 폴더를 확인해 주세요.', 3000);
      } catch (e) {
        toast('저장이 막혔어요. 브라우저에서 다운로드를 허용해 주세요.', 4000);
      }
    };
    img.onerror = () => toast('사진을 불러오지 못했어요.', 3000);
    img.src = p.src;
  }

  /* ----- 최종 엔딩 ----- */
  function showFinal() {
    const all = allDone();
    $('#final-rank').textContent = all
      ? '등급 · 크리스마스 수호 마법사'
      : '등급 · 견습 마법사 (남은 미션 ' + (MISSIONS().length - doneCount()) + '개)';
    $('#final-list').innerHTML = MISSIONS().map(m => {
      const isDone = !!S.progress.completed[m.id];
      return '<li class="' + (isDone ? 'ok' : '') + '"><span>' + m.no + '. ' + m.titleKo + '</span><span>' +
        (isDone ? '✦ ' + m.reward : '미완료') + '</span></li>';
    }).join('');
    $('#final-stars').textContent = '획득한 별 ✦ ' + S.progress.stars + ' / ' + MISSIONS().length;

    go('scr-final');
    const scr = $('#scr-final');
    scr.classList.remove('lit');
    setTimeout(() => scr.classList.add('lit'), 300);
    FX().setSnow(3);
    FX().blizzard(4000);
    for (let i = 0; i < 5; i++) {
      setTimeout(() => FX().burst(Math.random() * window.innerWidth, window.innerHeight * (0.3 + Math.random() * 0.25), '#f3d88f', 40), 600 + i * 450);
    }
  }

  /* ----- 교실 모드: 다음 학생 ----- */
  function resetClassroom() {
    if (!window.confirm('다음 학생을 위해 진행 상황과 찍은 사진을 모두 지울까요?')) return;
    S.progress = freshProgress();
    S.photos = [];
    toast('초기화했어요. 다음 학생이 시작할 수 있어요.');
    go('scr-hub');
  }

  /* ----- 동작 처리 (클릭 위임) ----- */
  function handleAction(name) {
    if (name === 'ending') {
      if (S.screen === 'scr-gallery') return showFinal();
      if (allDone()) return go('scr-door');
      return toast('모든 미션을 완료하면 마법의 문이 열려요.');
    }
    if (name === 'reset-classroom') return resetClassroom();
    if (name === 'next-mission') return goNext();
    if (name === 'to-missions') return go('scr-missions');
    if (name === 'to-photo') return go('scr-photo');
    if (name === 'retake') return retakePhoto();
    if (name === 'open-door') return openDoor();
    if (name === 'open-gift') return go('scr-gallery');
    if (name === 'back-learn') {
      const fromDemo = S.game && S.game.phase === 'demo';
      S.game = null;
      return go(fromDemo ? 'scr-missions' : 'scr-learn');
    }
  }

  function onClick(e) {
    const t = e.target.closest('[data-go],[data-mode],[data-mission],[data-preview],[data-action],[data-speak],[data-save]');
    if (!t) return;
    if (t.dataset.mode) return setMode(t.dataset.mode);
    if (t.dataset.preview !== undefined) return startDemo(Number(t.dataset.preview));
    if (t.dataset.mission !== undefined) return openMission(Number(t.dataset.mission));
    if (t.dataset.speak !== undefined) return learnReplay(Number(t.dataset.speak));
    if (t.dataset.save !== undefined) return savePng(Number(t.dataset.save));
    if (t.dataset.go) return go(t.dataset.go);
    if (t.dataset.action) return handleAction(t.dataset.action);
  }

  function back() {
    const to = BACK[S.screen];
    if (to) go(to);
  }

  /* 현재 화면에서 실제로 보이는 기본 버튼 (숨겨진 버튼은 건너뜀) */
  function visiblePrimary() {
    return Array.from(document.querySelectorAll('#' + S.screen + ' [data-primary]'))
      .find(el => !el.disabled && el.getClientRects().length > 0) || null;
  }

  /* ----- 키보드 조작 ----- */
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key;

    if (k === 'Escape') {
      e.preventDefault();
      return back();
    }
    if (k === 'Enter' || k === ' ') {
      // 버튼에 포커스가 있으면 브라우저의 기본 클릭을 그대로 따름 (중복 실행 방지)
      if (tag === 'BUTTON' || tag === 'A') return;
      if (S.screen === 'scr-game') {
        e.preventDefault();
        const next = $('#g-next');
        if (!next.classList.contains('hidden') && S.nextAction) return S.nextAction();
        return manualPass();
      }
      const p = visiblePrimary();
      if (p) { e.preventDefault(); p.click(); }
      return;
    }
    if (k === 'r' || k === 'R') {
      if (S.screen === 'scr-game') return replay();
      if (S.screen === 'scr-learn') return learnReplay();
      return;
    }
    if (k === 'h' || k === 'H') {
      if (S.screen === 'scr-game') return hint();
    }
  }

  /* ----- 시작 ----- */
  function init() {
    CMA.BGM.init();
    CMA.Students.init({ go });
    CMA.FX.init($('#fx'));
    Pose().onResult(onPose);
    Pose().onError((err) => {
      setCamError(err);
      toast('모션 인식이 멈췄어요. 카메라를 다시 시도하거나 교사 수동 진행을 사용해 주세요.', 4200);
    });

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    $('#mascot').addEventListener('click', onMascotClick);
    $('#gift-boxes').addEventListener('click', (e) => {
      const box = e.target.closest('.gift-box');
      if (box) openBox(box);
    });

    $('#btn-cam-retry').addEventListener('click', () => ensureCamera());
    $('#btn-cam-manual').addEventListener('click', () => {
      S.manual = true;
      $('#btn-cam-next').disabled = false;
      $('#g-manual').classList.remove('hidden');
      toast('교사 수동 진행: 카메라 없이 Enter 키나 "수동 통과" 버튼으로 동작을 넘길 수 있어요.', 4200);
    });
    $('#btn-cam-next').addEventListener('click', openLearn);
    $('#learn-go').addEventListener('click', () => startGame('practice'));
    $('#learn-replay').addEventListener('click', () => learnReplay());
    $('#g-replay').addEventListener('click', replay);
    $('#g-hint').addEventListener('click', hint);
    $('#g-next').addEventListener('click', () => { if (S.nextAction) S.nextAction(); });
    $('#g-manual').addEventListener('click', manualPass);

    // 예기치 못한 오류가 나도 전체 게임이 멈추지 않도록 안내만 표시
    window.addEventListener('error', () => toast('일시적인 오류가 있었어요. 계속 진행할 수 있어요.', 3000));
    window.addEventListener('unhandledrejection', () => toast('일시적인 오류가 있었어요. 계속 진행할 수 있어요.', 3000));

    if (!window.isSecureContext) {
      toast('카메라는 HTTPS 또는 localhost에서만 작동해요.', 5000);
    }
    go('scr-intro');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.CMA = window.CMA || {});
