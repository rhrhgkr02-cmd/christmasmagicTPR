/* ==========================================================================
   config.js — 게임 콘텐츠 설정
   · 미션 / 주문 / 단어 / 동작 정의를 한곳에서 관리합니다.
   · 주문은 "몸으로 바로 하는 명령"만 씁니다 (Raise / Wave / Open / Lean ...).
     추상적인 말(예: Save Christmas)은 TPR에 맞지 않아 쓰지 않습니다.
   · 동작 판정 임계값은 gestures.js 의 TH 에 있습니다.
   · 유지 시간(holdMs)은 이 파일의 GESTURE_DEFS 에서 조절합니다.
   ========================================================================== */
(function (CMA) {
  'use strict';

  /* 동작 정의 — label: 화면 표시명, hint: 부드러운 힌트 문구, holdMs: 유지 시간(ms) */
  CMA.GESTURE_DEFS = {
    bothHandsUp: { label: '양손 올리기',          hint: '양손을 머리 위로 높이 올려 보세요', holdMs: 700 },
    rightHandUp: { label: '오른손 올리기',        hint: '오른손만 머리 위로 올려 보세요',     holdMs: 700 },
    leftHandUp:  { label: '왼손 올리기',          hint: '왼손만 머리 위로 올려 보세요',       holdMs: 700 },
    armsSpread:  { label: '양팔 펼치기',          hint: '양팔을 옆으로 활짝 펼쳐 보세요',     holdMs: 700 },
    leanLeft:    { label: '왼쪽으로 기울이기',    hint: '몸을 자기 왼쪽으로 살짝 기울여 보세요', holdMs: 600 },
    leanRight:   { label: '오른쪽으로 기울이기',  hint: '몸을 자기 오른쪽으로 살짝 기울여 보세요', holdMs: 600 },
    wave:        { label: '양손 흔들기',          hint: '양손을 들고 좌우로 흔들어 보세요', swings: 3 },
    touchNose:   { label: '코 터치하기',         hint: '손을 들어 코 근처에 살짝 대 보세요', holdMs: 500 },
    heart:       { label: '하트 만들기',          hint: '두 손을 가슴 앞에서 모아 하트를 만들어 보세요', holdMs: 500 },
    crossArms:   { label: '팔짱 끼기',            hint: '두 팔을 가슴 앞에서 엇갈리게 끼어 보세요', holdMs: 700 },
    handsOnHips: { label: '허리에 양손',          hint: '두 손을 허리에 올려 보세요', holdMs: 700 },
    clap:        { label: '손뼉 치기',            hint: '두 손을 가슴 앞에서 모아 보세요 (앉아서도 OK)', holdMs: 700 }
  };

  /* 미션 정의
     short: 엔딩 문구에 쓰는 짧은 이름 ("○○ 마법을 성공적으로 했다!")
     steps: 각 주문 한 개. gestures 가 두 개 이상이면 순서대로 수행해야 성공.
     scene: 장면 이름 (scene.js 와 연결) */
  CMA.MISSIONS = [
    {
      id: 'snow', no: 1, glyph: '❄', scene: 'snow', short: '눈',
      title: 'Snow Spell', titleKo: '눈의 마법',
      situation: '마법학교에 눈이 내리지 않고 있어. 눈의 마법을 되살려야 해.',
      reward: '눈보라를 되살린 마법',
      words: [
        { en: 'raise', ko: '들어 올리다' }, { en: 'arms', ko: '팔' }, { en: 'up', ko: '위로' },
        { en: 'spread', ko: '펼치다' }, { en: 'clap', ko: '손뼉 치다' }, { en: 'hands', ko: '손' }
      ],
      steps: [
        { en: 'Raise your arms!', ko: '양팔을 위로 들어!', gestures: ['bothHandsUp'], fx: 'snowCrown', demo: 'snow-raise' },
        { en: 'Spread your arms!', ko: '양팔을 옆으로 펼쳐!', gestures: ['armsSpread'], fx: 'snowBurst', demo: 'snow-spread' },
        { en: 'Clap your hands!', ko: '손뼉 쳐!', gestures: ['clap'], fx: 'sparkleRain', demo: 'snow-clap' }
      ]
    },
    {
      id: 'rudolph', no: 2, glyph: '✧', scene: 'rudolph', short: '루돌프',
      title: "Rudolph's Magic", titleKo: '루돌프의 마법',
      situation: '루돌프의 빨간 코가 빛을 잃었어. 다시 깨워 줄 주문이 필요해.',
      reward: '빛나는 루돌프의 코',
      words: [
        { en: 'right', ko: '오른쪽' }, { en: 'left', ko: '왼쪽' }, { en: 'hand', ko: '손' },
        { en: 'nose', ko: '코' }, { en: 'touch', ko: '닿다' }
      ],
      steps: [
        { en: 'Raise your right hand!', ko: '오른손 들어!', gestures: ['rightHandUp'], fx: 'wandGold', demo: 'rud-right' },
        { en: 'Raise your left hand!', ko: '왼손 들어!', gestures: ['leftHandUp'], fx: 'wandRed', demo: 'rud-left' },
        { en: 'Touch your nose!', ko: '코 만져!', gestures: ['touchNose'], fx: 'noseGlow', demo: 'rud-nose' }
      ]
    },
    {
      id: 'gifts', no: 3, glyph: '❖', scene: 'gifts', short: '선물',
      title: 'Floating Presents', titleKo: '떠오르는 선물의 마법',
      situation: '선물 공장의 마법이 멈춰, 선물이 공중에 떠오르지 않아. 선물을 무사히 전달해 줘.',
      reward: '하늘을 나는 선물 상자',
      words: [
        { en: 'arms', ko: '팔' }, { en: 'up', ko: '위로' }, { en: 'lean', ko: '기울이다' },
        { en: 'left', ko: '왼쪽' }, { en: 'right', ko: '오른쪽' }
      ],
      steps: [
        { en: 'Raise your arms!', ko: '양팔 들어!', gestures: ['bothHandsUp'], fx: 'giftRise', demo: 'gift-raise' },
        { en: 'Lean to the left!', ko: '왼쪽으로 기울여!', gestures: ['leanLeft'], fx: 'giftRightRise', demo: 'gift-lean-left' },
        { en: 'Lean to the right!', ko: '오른쪽으로 기울여!', gestures: ['leanRight'], fx: 'giftLeftRise+firework', demo: 'gift-lean-right' }
      ]
    },
    {
      id: 'tree', no: 4, glyph: '★', scene: 'tree', short: '트리',
      title: 'Christmas Tree Spell', titleKo: '크리스마스트리의 마법',
      situation: '크리스마스트리의 장식과 별이 사라졌어. 나무에 빛을 되돌려 주자.',
      reward: '반짝이는 트리의 별',
      words: [
        { en: 'cross', ko: '엇갈리다' }, { en: 'arms', ko: '팔' }, { en: 'spread', ko: '펼치다' },
        { en: 'raise', ko: '들어 올리다' }
      ],
      steps: [
        { en: 'Cross your arms!', ko: '팔짱 껴!', gestures: ['crossArms'], fx: 'treeBase', demo: 'tree-cross' },
        { en: 'Spread your arms!', ko: '양팔 벌려!', gestures: ['armsSpread'], fx: 'treeBranches', demo: 'tree-spread' },
        { en: 'Raise your arms!', ko: '양팔 들어!', gestures: ['bothHandsUp'], fx: 'treeStar', demo: 'tree-raise' }
      ]
    },
    {
      id: 'final', no: 5, glyph: '✺', scene: 'final', short: '마지막 크리스마스',
      title: 'The Final Christmas Spell', titleKo: '마지막 크리스마스 마법',
      situation: '마법의 문이 닫혀 있어. 마지막 주문으로 문을 열자.',
      reward: '크리스마스를 지킨 마법의 문',
      words: [
        { en: 'hands', ko: '손' }, { en: 'hips', ko: '허리' }, { en: 'cross', ko: '엇갈리다' },
        { en: 'arms', ko: '팔' }, { en: 'spread', ko: '펼치다' }
      ],
      steps: [
        { en: 'Put your hands on your hips!', ko: '양손 허리에 올려!', gestures: ['handsOnHips'], fx: 'goldBelt', demo: 'final-hips' },
        { en: 'Cross your arms!', ko: '팔짱 껴!', gestures: ['crossArms'], fx: 'elfGlow', demo: 'final-cross' },
        { en: 'Spread your arms!', ko: '양팔 벌려!', gestures: ['armsSpread'], fx: 'finale', demo: 'final-spread' }
      ]
    }
  ];
})(window.CMA = window.CMA || {});
