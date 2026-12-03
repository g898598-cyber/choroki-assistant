/* ============================================================
   초록이에이전트 CHOROKI AGENT — profile.js
   ‘내 AI 성향 진단’ — 8문항 자기이해 코치.
   심리·의학적 진단이 아니라 스스로를 돌아보는 참고 자료이며,
   결과는 이 브라우저에만 저장됩니다.
   ============================================================ */
(function (global) {
  'use strict';

  var S = global.ChorokiStore;

  var DIMS = [
    { key: 'cre', label: '창의 기획' },
    { key: 'pro', label: '문제 해결' },
    { key: 'exe', label: '실행력' },
    { key: 'col', label: '협업' },
    { key: 'ai', label: 'AI 활용' },
    { key: 'grit', label: '지속력' }
  ];

  var STRENGTH = {
    cre: '새로운 관점으로 판을 다시 짜는 힘',
    pro: '복잡한 문제를 구조로 바꾸는 힘',
    exe: '생각을 결과물로 바꾸는 추진력',
    col: '사람을 움직이고 신뢰를 쌓는 힘',
    ai: 'AI를 도구 이상으로 쓰는 레버리지',
    grit: '끝까지 붙잡고 완성하는 힘'
  };
  var GROW = {
    cre: '익숙한 방식에 머물면 기획이 단조로워질 수 있어요. 하루 10분 ‘만약 ~라면?’을 적어 보세요.',
    pro: '문제가 꼬였을 때 원인 파악보다 실행이 앞설 수 있어요. 문제를 한 문장으로 쓰고 원인 3가지를 적어 보세요.',
    exe: '계획이 길어지면 시작이 늦어질 수 있어요. 미뤄 둔 일의 첫 행동을 5분만 시작해 보세요.',
    col: '혼자 처리하려다 협업 기회를 놓칠 수 있어요. 상대 의견을 내 말로 요약해 되돌려 주세요.',
    ai: '도구 활용이 늦으면 반복 업무에 시간을 씁니다. 오늘 할 일 하나를 AI 초안으로 맡기고 다듬어 보세요.',
    grit: '흥미가 식으면 마무리가 약해질 수 있어요. 가장 작은 미션 하나를 3일 연속 체크해 보세요.'
  };
  var MISSION = {
    cre: { title: '아이디어 3개', text: '하루 10분, ‘만약 ~라면?’을 3개 적어 보기' },
    pro: { title: '문제 정의', text: '오늘의 문제를 한 문장으로 쓰고 원인 3가지 적기' },
    exe: { title: '5분 시작', text: '미뤄 둔 일의 첫 행동을 5분만 지금 시작하기' },
    col: { title: '요약해 돌려주기', text: '상대 의견을 내 말로 요약해 되돌려 주기 (하루 1회)' },
    ai: { title: 'AI 초안', text: '오늘 할 일 하나를 AI에게 초안으로 맡기고 다듬기' },
    grit: { title: '3일 연속', text: '가장 작은 미션 하나를 3일 연속 체크하기' }
  };

  var TYPES = {
    TAI: { name: '전략적 개척자', emoji: '🧭', line: '생각을 생각으로 끝내지 않고, AI까지 붙여 결과로 만드는 사람입니다.', roles: ['프로덕트 기획', '사업기획', '그로스'] },
    TAi: { name: '신중한 설계자', emoji: '🛡️', line: '근거 없이는 움직이지 않고, 판을 설계한 뒤 조용히 완성하는 사람입니다.', roles: ['데이터 분석', '전략기획', '품질관리'] },
    TaI: { name: '협업형 전략가', emoji: '🤝', line: '큰 그림을 그리면서 사람을 모아 함께 도달하는 사람입니다.', roles: ['프로젝트 리드', 'HR', '파트너십'] },
    Tai: { name: '묵직한 분석가', emoji: '📊', line: '말보다 숫자로 증명하고, 맡은 일을 오래 붙잡고 완성하는 사람입니다.', roles: ['재무·회계', '리서치', '운영'] },
    tAI: { name: '현장형 실행가', emoji: '⚡', line: '일단 작게 만들어 돌려보고, 빠르게 고쳐 더 좋게 만드는 사람입니다.', roles: ['마케팅', '영업', '창업 전반'] },
    tAi: { name: '꼼꼼한 검증가', emoji: '🔍', line: '빠르게 하되 한 번 더 확인하고, 허점을 먼저 찾아내는 사람입니다.', roles: ['QA', '감사', '운영관리'] },
    taI: { name: '팀을 살리는 실행가', emoji: '🌱', line: '옆 사람이 일하고 싶게 만들고, 팀의 속도를 끌어올리는 사람입니다.', roles: ['고객성공', '교육·HRD', '팀 리드'] },
    tai: { name: '조용한 장인', emoji: '🛠️', line: '한 우물을 깊게 파서 대체하기 어려운 결과를 내는 사람입니다.', roles: ['개발', '콘텐츠 제작', '전문직'] }
  };

  var QUESTIONS = [
    { q: '새 프로젝트를 맡았을 때, 가장 먼저 하는 일은?', a: [
      { t: '목표와 성공 기준부터 표로 정리한다', d: { pro: 2, cre: 1 }, ax: { T: 1 } },
      { t: '일단 30분 안에 초안을 만들어 돌려 본다', d: { exe: 2, grit: 1 }, ax: { T: -1 } },
      { t: '쓸 수 있는 AI 도구부터 붙여 본다', d: { ai: 2, exe: 1 }, ax: {} },
      { t: '관련 자료와 사례를 모아 지도를 그린다', d: { cre: 2, ai: 1 }, ax: { T: 1 } }
    ] },
    { q: '함께 일할 사람이 정해졌을 때, 나의 방식은?', a: [
      { t: '먼저 각자 역할과 일정을 맞춘다', d: { col: 2, pro: 1 }, ax: { A: 1 } },
      { t: '내 몫을 조용히 끝내 놓고 공유한다', d: { grit: 2, exe: 1 }, ax: { A: -1 } },
      { t: '대화로 분위기를 풀고 아이디어를 끌어낸다', d: { col: 2, cre: 1 }, ax: { A: 1 } },
      { t: '회의 대신 문서로 정리해 공유한다', d: { pro: 2, col: 1 }, ax: { A: -1 } }
    ] },
    { q: 'AI를 업무에 쓸 때, 나와 가장 가까운 것은?', a: [
      { t: '거의 모든 단계에서 먼저 써 본다', d: { ai: 2, exe: 1 }, ax: { I: 1 } },
      { t: '초안은 맡기고 결론은 내가 검증한다', d: { ai: 2, pro: 1 }, ax: { I: 1 } },
      { t: '민감한 정보는 빼고 필요한 곳에만 쓴다', d: { ai: 1, grit: 1 }, ax: { I: -1 } },
      { t: 'AI 없이 직접 하는 편이 빠르다', d: { exe: 2, grit: 1 }, ax: { I: -1 } }
    ] },
    { q: '마감 3일 전, 계획이 어긋났다. 그때 나는?', a: [
      { t: '우선순위를 다시 짜고 범위를 줄인다', d: { pro: 2, grit: 1 }, ax: { T: 1 } },
      { t: '될 때까지 밀어붙인다', d: { exe: 2, grit: 1 }, ax: { T: -1 } },
      { t: '주변에 도움을 요청해 병렬로 돌린다', d: { col: 2, pro: 1 }, ax: {} },
      { t: '새로운 방법으로 빠르게 우회한다', d: { cre: 2, exe: 1 }, ax: { T: -1 } }
    ] },
    { q: '내가 가장 편한 작업 방식은?', a: [
      { t: '여럿이 실시간으로 부딪히며 만드는 것', d: { col: 2, cre: 1 }, ax: { A: 1 } },
      { t: '혼자 깊게 몰입해 완성하는 것', d: { grit: 2, pro: 1 }, ax: { A: -1 } },
      { t: '오전엔 혼자, 오후엔 함께 — 둘 다', d: { col: 1, grit: 1, exe: 1 }, ax: { A: 1 } },
      { t: '도구와 자동화로 혼자 처리하는 것', d: { ai: 2, exe: 1 }, ax: { A: -1 } }
    ] },
    { q: '새로운 기술이 나오면 어떻게 하나?', a: [
      { t: '베타부터 써 보고 후기를 남긴다', d: { ai: 2, cre: 1 }, ax: { I: 1 } },
      { t: '공식 문서와 한계를 먼저 읽는다', d: { pro: 2, ai: 1 }, ax: { I: -1 } },
      { t: '업무에 붙일 방법을 바로 실험한다', d: { ai: 2, exe: 1 }, ax: { I: 1 } },
      { t: '검증된 것만 안정적으로 쓴다', d: { grit: 2, pro: 1 }, ax: { I: -1 } }
    ] },
    { q: '좋은 결과를 만드는 힘은 무엇이라고 생각하나?', a: [
      { t: '치밀한 설계와 판단', d: { pro: 2, cre: 1 }, ax: { T: 1 } },
      { t: '빠른 실행과 반복', d: { exe: 2, grit: 1 }, ax: { T: -1 } },
      { t: '사람을 움직이는 관계', d: { col: 2, cre: 1 }, ax: {} },
      { t: '꾸준히 버티는 힘', d: { grit: 2, exe: 1 }, ax: { T: -1 } }
    ] },
    { q: '1년 뒤, 나는 어디에 있고 싶나?', a: [
      { t: '새 사업·프로젝트를 이끌고 있다', d: { cre: 1, pro: 1, exe: 1 }, ax: { T: 1, I: 1 } },
      { t: 'AI와 일하는 방식을 완전히 바꿔 놓았다', d: { ai: 2, exe: 1 }, ax: { I: 1, A: 1 } },
      { t: '팀을 키워 더 큰 일을 맡고 있다', d: { col: 2, pro: 1 }, ax: { A: 1 } },
      { t: '한 분야의 전문가로 더 깊어졌다', d: { grit: 2, pro: 1 }, ax: { A: -1, I: -1 } }
    ] }
  ];

  var MAXPTS = {};
  DIMS.forEach(function (d) {
    MAXPTS[d.key] = QUESTIONS.reduce(function (sum, q) {
      return sum + Math.max.apply(null, q.a.map(function (o) { return o.d[d.key] || 0; }));
    }, 0);
  });

  var mode = 'intro';       // intro | quiz | result
  var answers = [];
  var qIndex = 0;
  var busy = false;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg, kind) {
    if (global.ChorokiUI && ChorokiUI.toast) ChorokiUI.toast(msg, kind);
  }

  /* ---------------- 계산 ---------------- */
  function computeResult(ans) {
    var pts = {}; var ax = { T: 0, A: 0, I: 0 };
    DIMS.forEach(function (d) { pts[d.key] = 0; });
    ans.forEach(function (optIndex, qi) {
      var q = QUESTIONS[qi]; if (!q) return;
      var opt = q.a[optIndex]; if (!opt) return;
      Object.keys(opt.d).forEach(function (k) { pts[k] += opt.d[k]; });
      Object.keys(opt.ax || {}).forEach(function (k) { ax[k] += opt.ax[k]; });
    });
    var dims = {};
    DIMS.forEach(function (d) {
      var max = MAXPTS[d.key] || 1;
      dims[d.key] = clamp(72 + Math.round(Math.pow(pts[d.key] / max, 0.55) * 26), 72, 98);
    });
    var weights = { cre: 0.15, pro: 0.2, exe: 0.2, col: 0.15, ai: 0.15, grit: 0.15 };
    var overall = 0;
    DIMS.forEach(function (d) { overall += dims[d.key] * weights[d.key]; });
    overall = Math.round(overall);
    var t = ax.T > 0 ? 'T' : ax.T < 0 ? 't' : (dims.cre + dims.pro >= dims.exe + dims.grit ? 'T' : 't');
    var a = ax.A > 0 ? 'A' : ax.A < 0 ? 'a' : (dims.col >= 82 ? 'A' : 'a');
    var i = ax.I > 0 ? 'I' : ax.I < 0 ? 'i' : (dims.ai >= 82 ? 'I' : 'i');
    var code = t + a + i;
    var sorted = DIMS.slice().sort(function (x, y) { return dims[y.key] - dims[x.key]; });
    var top = sorted.slice(0, 2).map(function (d) { return d.key; });
    var low = sorted.slice(-2).reverse().map(function (d) { return d.key; });
    return { code: code, dims: dims, overall: overall, top: top, low: low, ts: Date.now(), answers: ans.slice() };
  }

  function currentResult() {
    var p = S.state.profile;
    if (!p || !p.result || !TYPES[p.result.code]) return null;
    return p.result;
  }

  /* ---------------- 렌더 ---------------- */
  function render(force) {
    var host = $('#profileBody');
    if (!host) return;
    if (busy && !force) return;
    if (mode === 'quiz' && !force) { return; }
    if (mode === 'result') {
      var r = currentResult();
      if (r) { host.innerHTML = resultHTML(r); animateBars(); return; }
      mode = 'intro';
    }
    if (mode === 'quiz') { host.innerHTML = quizHTML(); bindQuiz(); return; }
    host.innerHTML = introHTML();
    var b = $('#profileStart');
    if (b) b.addEventListener('click', start);
    var b2 = $('#profileStart2');
    if (b2) b2.addEventListener('click', start);
  }

  function disclaimer() {
    return '<p class="fineprint profile-note">이 진단은 나를 돌아보고 성장 계획을 세우기 위한 <b>참고 자료</b>입니다. ' +
      '심리·의학적 진단이나 채용·평가 자료가 아니며, 점수는 정답이 아니라 지금의 나를 비추는 거울입니다. 결과는 이 브라우저에만 저장됩니다.</p>';
  }

  function introHTML() {
    var r = currentResult();
    return '' +
      '<div class="profile-hero card">' +
        '<div class="ph-left">' +
          '<span class="ph-badge">🧠 내 AI 성향 진단</span>' +
          '<h2>나는 어떤 방식으로 일하고, 무엇으로 성장할까요?</h2>' +
          '<p class="desc">8문항 · 약 1분. 협업·실행·AI 활용 등 6가지 지표로 나의 일하는 방식을 살펴보고, 부족한 지표는 <b>초록이 업무 탭의 성장 미션</b>으로 바로 등록할 수 있습니다.</p>' +
          '<div class="btn-row">' +
            '<button class="btn btn-primary" id="profileStart" type="button">' + (r ? '다시 진단하기' : '진단 시작') + '</button>' +
            (r ? '<button class="btn btn-ghost" id="profileStart2" type="button">지난 결과 보기</button>' : '') +
          '</div>' +
          disclaimer() +
        '</div>' +
        '<div class="ph-art" aria-hidden="true">' +
          '<div class="ph-avatar">' + headSVG() + '<span class="ph-score">' + (r ? r.overall : '?') + '</span></div>' +
          '<div class="ph-tags">' + DIMS.map(function (d) { return '<span>' + d.label + '</span>'; }).join('') + '</div>' +
        '</div>' +
      '</div>' +
      (r ? resultHTML(r) : '') ;
  }

  function headSVG() {
    return '<svg viewBox="0 0 120 120" width="132" height="132" role="img" aria-label="성향 진단 캐릭터">' +
      '<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5BD69B"/><stop offset="1" stop-color="#0F7A52"/></linearGradient></defs>' +
      '<circle cx="60" cy="66" r="38" fill="#EAF8F1"/>' +
      '<path d="M60 20c16 0 27 11 27 25 0 6-2 11-6 15 10 6 16 17 16 30 0 3-2 5-5 5H28c-3 0-5-2-5-5 0-13 6-24 16-30-4-4-6-9-6-15 0-14 11-25 27-25Z" fill="url(#pg)"/>' +
      '<circle cx="49" cy="60" r="3.4" fill="#08301F"/><circle cx="71" cy="60" r="3.4" fill="#08301F"/>' +
      '<path d="M51 71c3 3 6 4 9 4s6-1 9-4" stroke="#08301F" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '</svg>';
  }

  function quizHTML() {
    var q = QUESTIONS[qIndex];
    var keys = ['A', 'B', 'C', 'D'];
    return '' +
      '<div class="quiz-card card">' +
        '<div class="quiz-top">' +
          '<span class="quiz-idx">Q' + (qIndex + 1) + ' <small>/ ' + QUESTIONS.length + '</small></span>' +
          '<div class="quiz-progress"><i style="width:' + ((qIndex + 1) / QUESTIONS.length * 100) + '%"></i></div>' +
        '</div>' +
        '<h2 class="quiz-q">' + esc(q.q) + '</h2>' +
        '<div class="quiz-opts" id="quizOpts">' + q.a.map(function (o, i) {
          return '<button class="option" type="button" data-i="' + i + '"><span class="key">' + keys[i] + '</span><span>' + esc(o.t) + '</span></button>';
        }).join('') + '</div>' +
        '<div class="quiz-foot">' +
          '<button class="text-btn" id="quizBack" type="button"' + (qIndex === 0 ? ' hidden' : '') + '>← 이전 문항</button>' +
          '<span class="hint">정답은 없습니다. 지금의 나와 가까운 쪽을 고르세요.</span>' +
        '</div>' +
      '</div>';
  }

  function bindQuiz() {
    $$('#quizOpts .option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (busy) return;
        var i = Number(btn.dataset.i);
        answers[qIndex] = i;
        $$('#quizOpts .option').forEach(function (x) { x.classList.remove('is-picked'); });
        btn.classList.add('is-picked');
        busy = true;
        setTimeout(function () {
          busy = false;
          if (qIndex < QUESTIONS.length - 1) { qIndex++; mode = 'quiz'; render(true); }
          else finish();
        }, 200);
      });
    });
    var back = $('#quizBack');
    if (back) back.addEventListener('click', function () {
      if (qIndex > 0) { qIndex--; mode = 'quiz'; render(true); }
    });
  }

  function start() {
    answers = [];
    qIndex = 0;
    mode = 'quiz';
    render(true);
  }

  function finish() {
    var r = computeResult(answers);
    S.setProfile({ result: r, missions: {}, updatedAt: S.nowISO() });
    mode = 'result';
    render(true);
    toast('진단을 마쳤습니다. 점수는 ' + r.overall + '점, 유형은 ' + r.code + '입니다.', 'ok');
  }

  function resultHTML(r) {
    var type = TYPES[r.code];
    var p = S.state.profile || {};
    var missions = p.missions || {};
    var registered = p.registered || {};
    return '' +
      '<div class="result-card card">' +
        '<div class="res-head">' +
          '<div class="res-avatar">' + headSVG() + '<span class="res-score" aria-label="종합 점수 ' + r.overall + '점">' + r.overall + '</span></div>' +
          '<div class="res-id">' +
            '<div class="res-metaline">내 AI 성향 스코어 <b>' + r.overall + '</b><span class="muted">/100</span></div>' +
            '<div class="res-type"><span class="type-code">' + r.code + '</span><span class="type-name">' + type.emoji + ' ' + type.name + '</span></div>' +
            '<p class="res-line">' + esc(type.line) + '</p>' +
            '<div class="res-roles">' + type.roles.map(function (x) { return '<span class="kw">#' + esc(x) + '</span>'; }).join('') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="res-bars" id="resBars">' + DIMS.map(function (d) {
          var s = r.dims[d.key];
          return '<div class="bar-row' + (s < 78 ? ' low' : '') + '">' +
            '<span>' + d.label + '</span><b>' + s + '점</b>' +
            '<div class="bar-track"><div class="bar-fill" data-w="' + s + '"></div></div></div>';
        }).join('') + '</div>' +
        '<div class="res-cols">' +
          '<div class="res-box"><h3>지금 잘 쓰고 있는 힘</h3><ul>' + r.top.map(function (k) {
            var d = dimsOf(k);
            return '<li><b>' + d.label + ' ' + r.dims[k] + '점</b><span>' + STRENGTH[k] + '</span></li>';
          }).join('') + '</ul></div>' +
          '<div class="res-box grow"><h3>다음에 키워 볼 힘</h3><ul>' + r.low.map(function (k) {
            var d = dimsOf(k);
            return '<li><b>' + d.label + ' ' + r.dims[k] + '점</b><span>' + GROW[k] + '</span></li>';
          }).join('') + '</ul></div>' +
        '</div>' +
        '<div class="section-label">성장 미션 — 초록이 업무로 바로 등록</div>' +
        '<ul class="mission-list">' + r.low.map(function (k) {
          var m = MISSION[k];
          var d = dimsOf(k);
          var done = !!(missions[k] === true);
          var taskId = registered[k];
          return '<li class="mission' + (done ? ' is-done' : '') + '">' +
            '<label class="mission-check"><input type="checkbox" data-mission="' + k + '"' + (done ? ' checked' : '') + ' aria-label="' + esc(m.title) + ' 완료"><span></span></label>' +
            '<div class="mission-body"><b>' + m.title + '</b><span>' + m.text + '</span>' +
              '<small>' + d.label + ' ' + r.dims[k] + '점 · ' + STRENGTH[k].replace('힘', '힘을') + ' 기르는 연습</small></div>' +
            (taskId
              ? '<span class="mission-registered">업무 등록됨</span>'
              : '<button class="btn btn-ghost btn-sm" type="button" data-register="' + k + '">업무에 등록</button>') +
          '</li>';
        }).join('') + '</ul>' +
        '<div class="res-actions">' +
          '<button class="btn btn-primary" id="profileCard" type="button">결과 카드 PNG 저장</button>' +
          '<button class="btn btn-ghost" id="profileCopy" type="button">텍스트 복사</button>' +
          '<button class="btn btn-ghost" id="profileRetake" type="button">다시 진단</button>' +
        '</div>' +
        disclaimer() +
      '</div>';
  }

  function dimsOf(k) {
    return DIMS.filter(function (d) { return d.key === k; })[0];
  }

  function animateBars() {
    requestAnimationFrame(function () {
      setTimeout(function () {
        $$('#resBars .bar-fill').forEach(function (f) { f.style.width = f.getAttribute('data-w') + '%'; });
      }, 60);
    });
  }

  /* ---------------- 미션 → 업무 ---------------- */
  function registerMission(k) {
    var r = currentResult();
    if (!r) return;
    var m = MISSION[k];
    var d = dimsOf(k);
    var task = S.addTask({
      title: '[성장 미션] ' + m.title,
      detail: m.text + '\n\n진단 결과: ' + d.label + ' ' + r.dims[k] + '점 · ' + r.code + ' ' + TYPES[r.code].name,
      module: 'life',
      priority: '보통',
      source: '성향 진단',
      steps: [m.text, '일주일 동안 해 보고 느낀 점 한 줄 적기', '다음 진단에서 점수 변화 확인하기']
    });
    if (!task) { toast('업무를 등록하지 못했습니다.', 'err'); return; }
    var p = S.state.profile || { result: r, missions: {} };
    p.registered = p.registered || {};
    p.registered[k] = task.id;
    S.setProfile(p);
    toast('업무 탭에 성장 미션을 등록했습니다.', 'ok');
    render(true);
  }

  function toggleMission(k, checked) {
    var p = S.state.profile;
    if (!p) return;
    p.missions = p.missions || {};
    p.missions[k] = checked;
    S.setProfile(p);
    toast(checked ? '미션을 완료로 표시했습니다.' : '완료 표시를 해제했습니다.');
    render(true);
  }

  /* ---------------- 공유 ---------------- */
  function wrapText(ctx, text, maxWidth) {
    var words = String(text).split(' ');
    var lines = [], line = '';
    words.forEach(function (w) {
      var probe = line ? line + ' ' + w : w;
      if (ctx.measureText(probe).width > maxWidth && line) { lines.push(line); line = w; }
      else line = probe;
    });
    if (line) lines.push(line);
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCard(r) {
    var W = 1080, H = 1350;
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    var font = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    var g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.55, '#F3FBF7'); g.addColorStop(1, '#E4F6EE');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // 상단 초록 띠
    x.fillStyle = '#0F7A52';
    x.fillRect(0, 0, W, 18);
    // 로고
    x.fillStyle = '#0F7A52';
    roundRect(x, 64, 64, 76, 76, 22); x.fill();
    x.fillStyle = '#FFFFFF';
    x.font = '900 40px ' + font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('초', 102, 104);
    x.textAlign = 'left';
    x.fillStyle = '#06301D'; x.font = '900 38px ' + font;
    x.fillText('초록이에이전트', 160, 92);
    x.fillStyle = '#71827A'; x.font = '600 22px ' + font;
    x.fillText('CHOROKI AGENT · 내 AI 성향 진단', 161, 124);

    // 점수
    x.textAlign = 'center';
    x.fillStyle = '#0F7A52'; x.font = '900 200px ' + font;
    x.fillText(String(r.overall), W / 2 - 30, 372);
    x.fillStyle = 'rgba(15,122,82,.55)'; x.font = '800 42px ' + font;
    x.fillText('/100', W / 2 + 170, 430);

    // 유형
    x.font = '900 30px ' + font;
    var codeW = x.measureText(r.code).width + 44;
    x.fillStyle = '#D6F1E4';
    roundRect(x, W / 2 - 300, 500, codeW, 56, 16); x.fill();
    x.fillStyle = '#0F7A52'; x.textAlign = 'left';
    x.fillText(r.code, W / 2 - 300 + 22, 528);
    x.fillStyle = '#06301D'; x.font = '900 44px ' + font;
    x.fillText(TYPES[r.code].name, W / 2 - 300 + codeW + 18, 528);

    // 한 줄
    x.textAlign = 'center';
    x.fillStyle = '#33453B'; x.font = '600 27px ' + font;
    wrapText(x, TYPES[r.code].line, 820).forEach(function (ln) { x.fillText(ln, W / 2, 600); });

    // 6개 지표
    var top = 680;
    DIMS.forEach(function (d, i) {
      var y = top + i * 72;
      var s = r.dims[d.key];
      x.textAlign = 'left';
      x.fillStyle = '#33453B'; x.font = '700 25px ' + font;
      x.fillText(d.label, 110, y);
      x.textAlign = 'right';
      x.fillStyle = s < 78 ? '#B45309' : '#0F7A52'; x.font = '900 25px ' + font;
      x.fillText(s + '점', 970, y);
      x.textAlign = 'left';
      x.fillStyle = '#E3EDE7';
      roundRect(x, 110, y + 16, 860, 12, 6); x.fill();
      x.fillStyle = s < 78 ? '#E7B15F' : '#1CB87C';
      roundRect(x, 110, y + 16, Math.max(10, 860 * s / 100), 12, 6); x.fill();
    });

    // 강점
    x.fillStyle = '#FFFFFF';
    roundRect(x, 64, 1150, 952, 84, 20); x.fill();
    x.strokeStyle = '#D6F1E4'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#0F7A52'; x.font = '800 24px ' + font;
    x.textAlign = 'left';
    x.fillText('잘 쓰는 힘', 92, 1184);
    x.fillStyle = '#06301D'; x.font = '700 25px ' + font;
    x.fillText(r.top.map(function (k) { return dimsOf(k).label; }).join(' · '), 240, 1184);
    x.fillStyle = '#71827A'; x.font = '600 22px ' + font;
    x.fillText('초록이에이전트에서 1분이면 나도 진단할 수 있어요', 92, 1215);

    // 하단
    x.fillStyle = '#0F7A52'; x.fillRect(0, H - 12, W, 12);
    return c;
  }

  function downloadCard() {
    var r = currentResult();
    if (!r) return;
    var c = drawCard(r);
    c.toBlob(function (blob) {
      if (!blob) { toast('이미지 저장을 지원하지 않는 브라우저입니다.', 'err'); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '초록이에이전트_성향진단_' + r.code + '_' + r.overall + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('결과 카드를 저장했습니다.', 'ok');
    }, 'image/png');
  }

  function shareText(r) {
    return '내 AI 성향 스코어 ' + r.overall + '/100\n' +
      r.code + ' · ' + TYPES[r.code].name + '\n' +
      DIMS.map(function (d) { return d.label + ' ' + r.dims[d.key]; }).join(' · ') + '\n\n' +
      '초록이에이전트 · 내 AI 성향 진단';
  }

  function copyText() {
    var r = currentResult();
    if (!r) return;
    var text = shareText(r);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('결과 텍스트를 복사했습니다.', 'ok'); },
        function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('결과 텍스트를 복사했습니다.', 'ok'); }
    catch (e) { toast('복사하지 못했습니다. 화면을 직접 선택해 주세요.', 'err'); }
    ta.remove();
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    var host = $('#profileBody');
    if (!host) return;
    host.addEventListener('click', function (e) {
      var reg = e.target.closest('[data-register]');
      if (reg) { registerMission(reg.getAttribute('data-register')); return; }
      if (e.target.closest('#profileCard')) { downloadCard(); return; }
      if (e.target.closest('#profileCopy')) { copyText(); return; }
      if (e.target.closest('#profileRetake')) { start(); return; }
      if (e.target.closest('#profileStart')) { start(); return; }
      if (e.target.closest('#profileStart2')) { mode = 'result'; render(true); return; }
    });
    host.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-mission]');
      if (cb) toggleMission(cb.getAttribute('data-mission'), cb.checked);
    });
  }

  function init() {
    mode = currentResult() ? 'result' : 'intro';
    bind();
    render(true);
  }

  global.ChorokiProfile = {
    init: init,
    render: render,
    start: start,
    compute: computeResult,
    QUESTIONS: QUESTIONS,
    result: currentResult,
    downloadCard: downloadCard
  };
})(window);
