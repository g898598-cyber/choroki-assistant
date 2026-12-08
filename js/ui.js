/* ============================================================
   초록이 CHOROKI — ui.js
   화면 렌더링과 실제 동작(일정·업무 상태 전이·지침·기억·음성·AI)을 연결합니다.
   ============================================================ */
(function () {
  'use strict';

  var S = window.ChorokiStore;
  var D = window.ChorokiData;
  var SP = window.ChorokiSpeech;
  var NLU = window.ChorokiNLU;
  var AI = window.ChorokiAI;
  var GO = window.ChorokiGoogle;
  var SH = window.ChorokiShorts;
  var PF = window.ChorokiProfile;
  var CH = window.ChorokiCharacter;
  var MO = window.ChorokiMorning;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var view = 'home';
  var taskFilter = 'active';
  var sheetId = null;
  var sheetMode = 'task';
  var sheetSig = '';
  var editingInstr = null;
  var busy = false;
  var busyLabel = '';
  var toastTimer = null;
  var googleTab = 'gmail';
  var gmailCache = [];
  var blogCache = [];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

  function toast(msg, kind) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  /* ---------------- 화면 전환 ---------------- */
  var VIEW_TITLE = { chat: '', morning: '매일 아침 앞단', tasks: '업무 현황', shorts: '쇼츠 스튜디오', profile: '내 AI 성향 진단', connect: '연결', settings: '설정' };
  var APP_NAME = '초록이에이전트';

  function isDesktop() {
    try { return window.matchMedia('(min-width:1000px)').matches; } catch (e) { return false; }
  }

  function setDrawer(open) {
    var on = !!open && !isDesktop();
    document.body.classList.toggle('sb-open', on);
    var mb = $('#menuBtn');
    if (mb) mb.setAttribute('aria-expanded', on ? 'true' : 'false');
    var sc = $('#scrim');
    if (sc) sc.hidden = !on;
  }

  function toggleSidebar() {
    if (isDesktop()) {
      var col = document.body.classList.toggle('sb-collapsed');
      try { localStorage.setItem('choroki.sidebar', col ? 'collapsed' : 'open'); } catch (e) { /* 무시 */ }
      return;
    }
    setDrawer(!document.body.classList.contains('sb-open'));
  }

  function switchView(name) {
    if (name === 'home') name = 'chat';
    if (!VIEW_TITLE.hasOwnProperty(name)) name = 'chat';
    view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.dataset.view === name); });
    $$('.sb-item').forEach(function (b) { b.classList.toggle('is-active', b.dataset.goto === name); });
    var el = $('#view-' + name);
    if (el) el.scrollTop = 0;
    var t = $('#appbarTitle');
    if (t) t.textContent = VIEW_TITLE[name] || '';
    document.title = (VIEW_TITLE[name] ? VIEW_TITLE[name] + ' · ' : '') + APP_NAME + ' — 나의 AI 비서';
    setDrawer(false);
    if (name === 'chat') {
      renderChat(true);
      // Do not open the on-screen keyboard until the person taps the input.
    }
    if (name === 'settings') renderSettings();
    if (name === 'morning') renderMorning();
    if (name === 'connect') renderGoogle();
    if (name === 'profile' && PF) PF.render();
    if (name === 'tasks') renderTasks();
    try {
      var q = name === 'chat' ? location.pathname : '?view=' + name;
      history.replaceState(null, '', q);
    } catch (e) { /* 구형 브라우저 */ }
  }

  /* ---------------- 대화 (홈) ---------------- */
  var PROMPTS = [
    { label:'오늘 일정 보기', act:'chip', text:'오늘 일정 보여줘' },
    { label:'일정 넣기', act:'fill-chat', text:'내일 오후 3시 ' },
    { label:'메일 확인', act:'chip', text:'메일 확인' },
    { label:'그림 만들기', act:'fill-chat', text:'그림 만들어 줘: ' }
  ];

  function renderPrompts() {
    var box = $('#homeChips');
    if (!box) return;
    box.innerHTML = PROMPTS.map(function (c) {
      return '<button class="chip" type="button" data-act="' + c.act + '" data-text="' + esc(c.text) + '">' + esc(c.label) + '</button>';
    }).join('');
  }

  function emptyStateHTML() {
    return '<div class="chat-empty">' +
      '<div class="ce-art" data-avatar="big" aria-hidden="true"></div>' +
      '<h1>무엇을 도와드릴까요?</h1>' +
      '<p>아래 버튼을 누르거나, 할 일을 적어서 보내세요.</p>' +
    '</div>';
  }

  function cardShell(icon, title, sub, action, body) {
    return '<div class="act-card">' +
      '<div class="act-card-top">' +
        '<span class="act-ic" aria-hidden="true">' + icon + '</span>' +
        '<span class="act-main"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></span>' +
        action +
      '</div>' +
      (body ? '<div class="act-body">' + body + '</div>' : '') +
    '</div>';
  }

  function agendaBody() {
    var evs = S.eventsOn(S.todayStr());
    var rows;
    if (!evs.length) {
      rows = '<div class="act-empty">이 앱에 저장된 오늘 일정이 없어요. 아래에서 추가할 수 있어요.</div>';
    } else {
      rows = '<div class="act-list">' + evs.map(function (e) {
        return '<div class="act-row' + (e.done ? ' is-done' : '') + '">' +
          '<button class="check" role="checkbox" aria-checked="' + (e.done ? 'true' : 'false') + '" ' +
            'data-act="toggle-event" data-id="' + e.id + '" aria-label="' + esc(e.title) + ' 완료 표시">' +
            '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.5 17 19 7"/></svg>' +
          '</button>' +
          '<span class="ar-title">' + esc(e.title) + '</span>' +
          '<span class="ar-time">' + (e.time ? esc(e.time) : '시간 미정') + '</span>' +
        '</div>';
      }).join('') + '</div>';
    }
    return rows +
      '<div class="act-add">' +
        '<input class="ag-title" type="text" placeholder="일정 내용" aria-label="일정 내용">' +
        '<input class="ag-time" type="time" aria-label="시간">' +
        '<button class="btn btn-primary btn-sm" type="button" data-act="agenda-add">추가</button>' +
      '</div>';
  }

  function cardHTML(card) {
    if (!card || !card.type) return '';
    if (card.type === 'calendar-draft') {
      var draft = card.draft;
      if (!draft || !draft.id) return '';
      var done = S.state.chat.some(function (m) { return m.card && m.card.type === 'calendar-saved' && m.card.id === draft.id; });
      var newest = S.state.chat.slice().reverse().find(function (m){ return m.card && m.card.type === 'calendar-draft' && m.card.draft.id === draft.id; });
      if (newest && newest.card !== card) return '';
      return cardShell('📅', '구글 달력에 넣기', done ? '이미 저장했어요.' : '확인 버튼을 누르기 전에는 저장되지 않아요.',
        done ? '' : '<button class="act-btn" type="button" data-act="save-calendar-draft" data-id="' + esc(draft.id) + '">구글 달력에 저장</button>');
    }
    if (card.type === 'calendar-saved' && /^https:\/\/(?:www\.google\.com\/calendar\/|calendar\.google\.com\/)/i.test(card.url || '')) {
      return cardShell('📅', '구글 달력에 저장됨', '저장한 일정을 확인할 수 있어요.',
        '<a class="act-btn" href="' + esc(card.url) + '" target="_blank" rel="noopener">일정 열기</a>');
    }
    if (card.type === 'generated-image') {
      return '<div class="act-card" data-image-id="' + esc(card.id) + '">이미지 불러오는 중…</div>';
    }
    if (card.type === 'shorts') {
      return cardShell('🎬', '쇼츠 스튜디오', card.note || '이미지 여러 장 → 9:16 세로 영상(.mp4)을 실제로 인코딩합니다.',
        '<button class="act-btn" type="button" data-act="open-shorts">🎬 쇼츠 스튜디오 열기</button>');
    }
    if (card.type === 'profile') {
      return cardShell('🧠', '내 AI 성향 진단', '8문항 · 약 1분 · 점수·유형·성장 미션',
        '<button class="act-btn" type="button" data-act="open-profile">🧠 1분 성향 진단 시작</button>');
    }
    if (card.type === 'agenda') {
      return cardShell('📅', '이 앱에 저장된 오늘 일정', '구글 달력과는 별도로 관리돼요.', '', agendaBody());
    }
    if (card.type === 'tasks') {
      var st = S.taskStats();
      var active = S.state.tasks.filter(function (t) { return t.status !== 'done'; }).slice(0, 3);
      var body = '<div class="act-stats">' +
        '<span class="act-stat"><b>' + st.running + '</b>진행 중</span>' +
        '<span class="act-stat"><b>' + st.awaiting + '</b>승인 대기</span>' +
        '<span class="act-stat"><b>' + st.done + '</b>완료</span>' +
      '</div>' + (active.length
        ? '<div class="act-list">' + active.map(function (t) {
            return '<button class="act-row" type="button" data-act="open-task" data-id="' + t.id + '" style="width:100%;text-align:left">' +
              '<span class="ar-title">' + esc(t.title) + '</span>' +
              '<span class="ar-time">' + esc(D.STATUS_MAP[t.status].label) + ' ' + t.progress + '%</span>' +
            '</button>';
          }).join('') + '</div>'
        : '<div class="act-empty">진행 중인 업무가 없습니다. “업무 등록: 쇼츠 대본 작성”처럼 말해 보세요.</div>');
      return cardShell('📋', '업무 현황', st.total + '건 · 지시부터 완료까지 8단계',
        '<button class="act-btn ghost" type="button" data-goto="tasks">전체 보기</button>', body);
    }
    if (card.type === 'mail') {
      return cardShell('✉️', '메일 확인', 'Google을 연결하면 최근 메일을 읽고 요약합니다.',
        '<button class="act-btn" type="button" data-act="open-mail">연결에서 메일 보기</button>');
    }
    if (card.type === 'connect') {
      return cardShell('🔗', '연결', 'Google OAuth · 12개 모듈의 동작 범위',
        '<button class="act-btn" type="button" data-goto="connect">연결 열기</button>');
    }
    if (card.type === 'morning') {
      var pr = MO ? MO.progress() : { done: 0, total: 3 };
      return cardShell('🌅', '매일 아침 앞단', '오늘 ' + pr.done + '/' + pr.total + '종 검수 완료 · 10채널 기획·썸네일 카피·음악 영상',
        '<button class="act-btn" type="button" data-act="open-morning">🌅 오늘의 앞단 열기</button>');
    }
    if (card.type === 'settings') {
      return cardShell('⚙️', '설정', 'AI 키 · 프로젝트 지침 · 장기 기억',
        '<button class="act-btn" type="button" data-goto="settings">설정 열기</button>');
    }
    return '';
  }

  function bubble(m) {
    var mode = '';
    if (m.role === 'assistant') {
      var label = m.mode === 'local' ? '초록이' : (AI.PROVIDERS[m.mode] ? AI.PROVIDERS[m.mode].name : '초록이');
      mode = '<span class="msg-mode">' + esc(label) + '</span>';
    }
    var chips = '';
    if (m.role === 'assistant' && m.chips && m.chips.length) {
      chips = '<div class="msg-chips">' + m.chips.map(function (c) {
        return '<button class="msg-chip" type="button" data-act="chip" data-text="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>';
    }
    var card = m.role === 'assistant' ? cardHTML(m.card) : '';
    var avatar = m.role === 'assistant' ? '<div class="msg-avatar" data-avatar="1" aria-hidden="true"></div>' : '';
    return '<div class="msg ' + m.role + '">' + avatar +
      '<div class="msg-body">' +
        '<div class="bubble">' + nl2br(m.text) + '</div>' +
        card + chips +
        '<div class="msg-meta">' + mode + '<span class="msg-time">' + S.fmtTime(m.at) + '</span></div>' +
      '</div>' +
    '</div>';
  }

  var MINI_LINKS = [
    { label: '🌅 오늘 앞단', goto: 'morning' },
    { label: '오늘 일정', act: 'mini-agenda' },
    { label: '쇼핑·쇼츠 제작', goto: 'shorts' },
    { label: '성향 진단', goto: 'profile' },
    { label: '연결', goto: 'connect' },
    { label: '설정', goto: 'settings' }
  ];

  function renderHomeTop() {
    var st = S.taskStats();
    var r = $('#msRunning'), a = $('#msAwaiting'), d = $('#msDone');
    if (r) r.textContent = st.running;
    if (a) a.textContent = st.awaiting;
    if (d) d.textContent = st.done;
    var links = $('#homeLinks');
    if (!links) return;
    var morn = MO ? MO.progress() : null;
    links.innerHTML = MINI_LINKS.map(function (l) {
      var attr = l.goto ? 'data-goto="' + l.goto + '"' : 'data-act="' + l.act + '"';
      var label = l.label;
      if (l.goto === 'morning' && morn) label = '🌅 오늘 앞단 ' + morn.done + '/' + morn.total;
      return '<button class="mini-link" type="button" ' + attr + '>' + esc(label) + '</button>';
    }).join('');
  }

  function renderChat(scroll) {
    var el = $('#chatScroll');
    if (!el) return;
    var msgs = S.state.chat;
    var html = '';
    if (!msgs.length) {
      html = emptyStateHTML();
    } else {
      html = msgs.map(bubble).join('');
    }
    if (busy) {
      html += '<div class="msg assistant">' +
        '<div class="msg-avatar" data-avatar="1" aria-hidden="true"></div>' +
        '<div class="msg-body"><div class="bubble">' + esc(busyLabel || '요청을 처리하는 중이에요…') + '</div></div>' +
      '</div>';
    }
    el.innerHTML = html;
    if (window.ChorokiImages) window.ChorokiImages.render(el);
    $$('[data-avatar]', el).forEach(function (node) {
      CH.mount(node, { halo: node.dataset.avatar === 'big', sparkle: node.dataset.avatar === 'big' });
    });

    renderHomeTop();
    var send = $('#chatSend');
    if (send) send.disabled = busy;

    var chips = $('#homeChips');
    if (chips) chips.hidden = msgs.some(function (m) { return m.role === 'user'; });

    var note = $('#composerNote');
    if (note) {
      note.textContent = busy ? (busyLabel || '처리 중이에요…') : !navigator.onLine
        ? '인터넷이 끊겼어요. 이 앱의 일정과 할 일은 사용할 수 있어요.'
        : AI.hasKey() ? 'AI가 연결되어 있어요. 일정과 할 일도 여기서 관리하세요.'
        : '일정과 할 일은 바로 쓸 수 있어요. 자유 대화와 그림은 연결이 필요해요.';
    }
    var badge = $('#aiBadge');
    if (badge) {
      badge.textContent = AI.hasKey() ? '연결됨 · ' + AI.label() : '로컬 모드';
      badge.className = 'badge ' + (AI.hasKey() ? 'badge-live' : 'badge-local');
    }
    if (scroll !== false) el.scrollTop = el.scrollHeight;
  }

  /* ---------------- 매일 아침 앞단 ---------------- */
  var MORN_STATUS = {
    ok: { label: '검수 0건', cls: 'st-done' },
    issues: { label: '검수 필요', cls: 'st-error' },
    output: { label: '생성됨 · 검수 전', cls: 'st-review' },
    sent: { label: '지침 보냄', cls: 'st-planning' },
    none: { label: '아직', cls: 'st-received' }
  };
  var lastCheck = null;

  function copyText(text, okMsg) {
    if (!text) return;
    var done = function () { toast(okMsg || '복사했습니다.', 'ok'); };
    var fail = function () {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { toast('복사하지 못했습니다. 화면에서 직접 선택해 주세요.', 'err'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else { fail(); }
  }

  function morningCardHTML(p) {
    var st = MO.statusOf(p.id);
    var meta = MORN_STATUS[st] || MORN_STATUS.none;
    var out = MO.output(p.id);
    var chk = MO.checked(p.id);
    var html = '<div class="card morn-card">';
    html += '<div class="card-head"><div class="card-title">' + p.icon + ' ' + esc(p.time) + ' · ' + esc(p.title) + '</div>' +
      '<span class="status-pill ' + meta.cls + '" id="morn-st-' + p.id + '">' + esc(meta.label) + '</span></div>';
    html += '<p class="desc">' + esc(p.sub) + '</p>';
    html += '<div class="btn-row">' +
      '<button class="btn btn-primary btn-sm" type="button" data-act="morn-gen" data-id="' + p.id + '">▶ 지금 생성</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-act="morn-copy" data-id="' + p.id + '">⧉ 지침 복사</button>' +
      '</div>';
    html += '<details class="morn-details"><summary>지침 전문 보기</summary><pre class="morn-prompt">' + esc(MO.buildPrompt(p.id)) + '</pre></details>';
    if (out && out.text) {
      html += '<div class="morn-out-head"><b>생성 결과</b><span class="muted">' + esc(S.fmtTime(out.at)) + '</span>' +
        '<button class="text-btn" type="button" data-act="morn-copy-out" data-id="' + p.id + '">결과 복사</button></div>' +
        '<div class="result-box morn-out">' + esc(out.text.slice(0, 700)) + (out.text.length > 700 ? '\n… (대화에서 전체 보기)' : '') + '</div>';
    }
    if (chk) {
      html += '<div class="fineprint">검수 ' + esc(S.fmtTime(chk.at)) + ' · 문제 ' + chk.issues + '건' +
        (chk.verses && chk.verses.length ? ' · 구절 ' + esc(chk.verses.join(', ')) : '') + '</div>';
    }
    html += '</div>';
    return html;
  }

  function renderMorning() {
    var root = $('#morningRoot');
    if (!root || !MO) return;
    var pr = MO.progress();
    var list = MO.recentVerseList(30);
    var html = '<div class="page-head"><div>' +
      '<button class="text-btn back-link" type="button" data-goto="chat">← 대화로</button>' +
      '<h1 class="page-title">매일 아침 앞단</h1>' +
      '<p class="page-sub" id="mornProgress">' + esc(MO.dateLabel()) + ' · 3종 중 ' + pr.done + '종 검수 완료</p>' +
      '</div><div class="head-actions">' +
      '<button class="btn btn-ghost btn-sm" type="button" data-act="morn-reset">오늘 초기화</button>' +
      '</div></div>';

    html += '<div class="notice-card"><b>아침에 여기서 세 번만 누르면 됩니다.</b><br>' +
      '05:00 10채널 기획·대본 → 05:15 썸네일 카피·제목 → 05:30 음악 영상 기획. ' +
      'AI가 연결돼 있으면 [▶ 지금 생성]으로 앱 안에서 바로 만들고 결과를 자동 검수합니다. ' +
      'ChatGPT 예약 작업이 이미 돌고 있다면 그 결과를 아래 「결과 검수」에 붙여넣기만 해도 됩니다.<br>' +
      (AI.hasKey()
        ? '<span class="fineprint">지금 생성: ' + esc(AI.label()) + ' 연결됨 · ChatGPT 예약은 <a href="https://chatgpt.com/scheduled" target="_blank" rel="noopener">chatgpt.com/scheduled</a></span>'
        : '<span class="fineprint">AI 키가 없어 [▶ 지금 생성]은 지침 복사로 바뀝니다. 설정 → AI 연결에서 Gemini 무료 키를 넣으면 앱 안에서 바로 생성합니다.</span>') +
      '</div>';

    html += '<div class="morn-strip">' + MO.PRESETS.map(function (p) {
      var st = MO.statusOf(p.id);
      var meta = MORN_STATUS[st] || MORN_STATUS.none;
      return '<span class="morn-pill ' + (st === 'ok' ? 'is-ok' : st === 'none' ? '' : 'is-doing') + '" id="morn-pill-' + p.id + '">' + p.icon + ' ' + esc(p.time) + ' ' + esc(meta.label) + '</span>';
    }).join('') + '</div>';

    MO.PRESETS.forEach(function (p) { html += morningCardHTML(p); });

    html += '<div class="card">' +
      '<div class="card-head"><div class="card-title">📋 결과 검수</div><span class="count" id="mornIssueCount">-</span></div>' +
      '<p class="desc">ChatGPT나 다른 곳에서 만든 결과를 붙여넣으면 같은 규칙으로 검수합니다. 금지 소재 · 10채널 누락 · 성경 구절 중복 · 장절 한글 발음 · 숫자 발음표기를 자동으로 찾습니다.</p>' +
      '<div class="field-row"><select class="select" id="mornPick" aria-label="검수할 앞단 작업">' +
      MO.PRESETS.map(function (p) { return '<option value="' + p.id + '">' + p.icon + ' ' + esc(p.time) + ' ' + esc(p.title) + '</option>'; }).join('') +
      '</select></div>' +
      '<textarea id="mornPaste" rows="6" placeholder="생성 결과를 여기에 붙여넣으세요" aria-label="검수할 결과"></textarea>' +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn btn-primary btn-sm" type="button" data-act="morn-check">검수하기</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-act="morn-save">오늘 쓴 구절 저장</button>' +
      '</div><div id="mornCheckOut"></div></div>';

    html += '<div class="card">' +
      '<div class="card-head"><div class="card-title">📖 최근 사용 성경 구절</div><span class="count" id="mornVerseCount">' + list.length + '</span></div>' +
      '<p class="desc">다음 [▶ 지금 생성] 지침에 자동으로 들어가 같은 구절을 피합니다. (최근 30일)</p>' +
      '<div class="morn-verses" id="mornVerses">' + (list.length
        ? list.map(function (v) { return '<span class="tag">' + esc(v) + '</span>'; }).join('')
        : '<span class="muted">아직 기록이 없습니다. 결과를 검수한 뒤 「오늘 쓴 구절 저장」을 누르면 쌓입니다.</span>') + '</div>' +
      '<div class="btn-row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" type="button" data-act="morn-clear-verses">기록 지우기</button></div>' +
      '</div>';

    root.innerHTML = html;
  }

  function refreshMorningStatus() {
    var pr = MO.progress();
    renderHomeTop();
    var sub = $('#mornProgress');
    if (sub) sub.textContent = MO.dateLabel() + ' · 3종 중 ' + pr.done + '종 검수 완료';
    MO.PRESETS.forEach(function (p) {
      var el = $('#morn-st-' + p.id);
      if (!el) return;
      var st = MO.statusOf(p.id);
      var meta = MORN_STATUS[st] || MORN_STATUS.none;
      el.className = 'status-pill ' + meta.cls;
      el.textContent = meta.label;
      var pill = $('#morn-pill-' + p.id);
      if (pill) {
        pill.className = 'morn-pill ' + (st === 'ok' ? 'is-ok' : st === 'none' ? '' : 'is-doing');
        pill.textContent = p.icon + ' ' + p.time + ' ' + meta.label;
      }
    });
  }

  function refreshVerseBox() {
    var box = $('#mornVerses');
    if (!box) return;
    var list = MO.recentVerseList(30);
    box.innerHTML = list.length
      ? list.map(function (v) { return '<span class="tag">' + esc(v) + '</span>'; }).join('')
      : '<span class="muted">아직 기록이 없습니다.</span>';
    var c = $('#mornVerseCount');
    if (c) c.textContent = list.length;
  }

  function renderCheckResult(res) {
    var out = $('#mornCheckOut');
    if (!out) return;
    var html = '<div class="morn-findings">' + res.items.map(function (it) {
      var ic = it.level === 'ok' ? '✓' : it.level === 'warn' ? '!' : '✕';
      return '<div class="morn-finding ' + it.level + '"><b>' + ic + ' ' + esc(it.label) + '</b><span>' + esc(it.detail) + '</span></div>';
    }).join('') + '</div>' +
      '<div class="fineprint">' + (res.ok
        ? '금지 항목 0건입니다. 이 결과로 오늘 앞단을 시작해도 좋습니다.'
        : '문제 ' + res.issues + '건입니다. 고친 뒤 다시 검수해 주세요.') + '</div>';
    out.innerHTML = html;
    var pill = $('#mornIssueCount');
    if (pill) pill.textContent = res.issues ? res.issues + '건' : '0건';
  }

  function morningGenerate(id) {
    var p = MO.preset(id);
    if (!p) return;
    var prompt = MO.buildPrompt(id);
    MO.markSent(id);
    if (view !== 'chat') switchView('chat');
    S.addChat('user', p.icon + ' ' + p.title + ' 만들어 줘');
    renderChat(true);

    if (!AI.hasKey()) {
      copyText(prompt, '지침을 복사했습니다. ChatGPT에 붙여넣어 주세요.');
      S.addChat('assistant', 'AI 키가 없어 지침만 복사했습니다.\n\nChatGPT에 붙여넣어 결과를 받은 뒤, 「매일 아침 앞단 → 결과 검수」에 붙여넣으면 같은 규칙으로 검수합니다.\n설정 → AI 연결에서 Gemini 무료 키를 넣으면 이 버튼으로 앱 안에서 바로 생성합니다.',
        { mode: 'local', card: { type: 'morning' }, chips: [] });
      renderChat(true);
      return;
    }

    busy = true; renderChat(true);
    AI.generate({ text: prompt, maxTokens: 6000 }).then(function (text) {
      busy = false;
      MO.setOutput(id, text);
      var res = MO.check(id, text);
      S.addChat('assistant', text, { mode: AI.provider(), card: { type: 'morning' }, chips: [] });
      renderChat(true);
      toast(p.title + ' 완료 · ' + (res.ok ? '검수 0건' : '검수 ' + res.issues + '건'), res.ok ? 'ok' : 'err');
    }).catch(function (err) {
      busy = false;
      copyText(prompt, '지침을 복사했습니다.');
      S.addChat('assistant', '앞단 생성에 실패했습니다 — ' + err.message +
        '\n\n지침을 복사해 두었습니다. ChatGPT에 붙여넣어 만들거나, 잠시 뒤 다시 눌러 주세요.',
        { mode: 'local', card: { type: 'morning' }, chips: [] });
      renderChat(true);
    });
  }

  function isMorningRequest(text) {
    return /(앞단|아침\s*준비)/.test(text) && String(text).length <= 60;
  }

  /* 하루에 한 번, 새 대화 화면에 오늘 앞단 카드를 띄웁니다. */
  /* ---------------- 사이드바 ---------------- */
  function renderSidebar() {
    var stats = S.taskStats();
    var tc = $('#sbTaskCount');
    if (tc) {
      var open = stats.running + stats.awaiting;
      tc.textContent = open ? String(open) : '';
      tc.dataset.zero = open ? '0' : '1';
    }
    var thc = $('#sbThreadCount');
    if (thc) {
      thc.textContent = S.state.threads.length ? String(S.state.threads.length) : '';
      thc.dataset.zero = S.state.threads.length ? '0' : '1';
    }
    var box = $('#sbRecent');
    var list = $('#sbRecentList');
    if (!box || !list) return;
    var ths = S.state.threads.slice(0, 6);
    box.hidden = !ths.length;
    list.innerHTML = ths.map(function (t) {
      return '<button class="sb-thread" type="button" data-act="open-thread" data-id="' + t.id + '">' +
        esc(t.title) + '<small>' + S.fmtDate(t.at) + ' · ' + t.count + '개 메시지</small></button>';
    }).join('');
  }

  /* ---------------- 대화 기록 ---------------- */
  function openHistory() {
    sheetMode = 'history';
    sheetId = null;
    sheetSig = '';
    setDrawer(false);
    $('#sheetTitle').textContent = '대화 기록';
    renderHistory();
    $('#sheetBackdrop').hidden = false;
  }

  function renderHistory() {
    var box = $('#sheetBody');
    if (!box) return;
    var ths = S.state.threads;
    var cur = S.state.chat.length;
    box.innerHTML =
      '<div class="history-actions">' +
        '<button class="btn btn-primary btn-sm" type="button" data-act="new-chat">＋ 새 대화</button>' +
        (cur ? '<span class="muted">지금 대화 ' + cur + '개 메시지 · 저장하면 기록에 남습니다</span>' : '') +
      '</div>' +
      (ths.length
        ? '<div class="history-list">' + ths.map(function (t) {
            return '<div class="history-row">' +
              '<button class="history-main" type="button" data-act="open-thread" data-id="' + t.id + '">' +
                '<b>' + esc(t.title) + '</b>' +
                '<small>' + S.fmtDate(t.at) + ' · ' + t.count + '개 메시지</small>' +
              '</button>' +
              '<button class="history-del" type="button" data-act="del-thread" data-id="' + t.id + '" aria-label="기록 삭제">×</button>' +
            '</div>';
          }).join('') + '</div>'
        : '<div class="empty" style="margin-top:10px"><b>아직 저장된 대화가 없습니다</b>“새 대화”를 누르면 지금 대화가 기록에 남습니다.</div>');
  }

  function newChatNow() {
    if (busy) { toast('지금 요청이 끝난 뒤 새 대화를 시작해 주세요.'); return; }
    var had = S.state.chat.length;
    if (had && !window.confirm('지금 대화를 마치고 새 대화를 시작할까요? 지금 대화는 왼쪽 “대화 기록”에 남습니다.')) return;
    S.newChat();
    if (sheetMode === 'history') renderHistory();
    switchView('chat');
    renderChat(true);
    renderSidebar();
    if (had) toast('새 대화를 시작했습니다. 지난 대화는 기록에 있습니다.', 'ok');
  }

  function intentCard(text) {
    var t = String(text || '');
    if (/(쇼츠|숏츠|쇼트|숏트|숏폼|릴스|shorts|reels|영상)/i.test(t) && /(만들|제작|생성|렌더|편집|찍)/.test(t)) return { type: 'shorts' };
    if (/(성향|진단|mbti|검사|쓸\s*것인가|말\s*것인가)/i.test(t)) return { type: 'profile' };
    if (/(메일|메일함|받은편지|인박스)/.test(t) && /(확인|보여|읽|정리|봐)/.test(t)) return { type: 'mail' };
    if (/(일정|스케줄)/.test(t) && /(보여|알려|정리|뭐|목록|조회|있어|어때)/.test(t)) return { type: 'agenda' };
    if (/(업무|할\s*일)/.test(t) && /(현황|보여|목록|알려|뭐|진행)/.test(t)) return { type: 'tasks' };
    return null;
  }

  function openThreadNow(id) {
    if (busy) { toast('지금 요청이 끝난 뒤 다른 대화를 열어 주세요.'); return; }
    var th = S.openThread(id);
    if (!th) { toast('대화를 찾지 못했습니다.', 'err'); return; }
    closeSheet();
    switchView('chat');
    renderChat(true);
    renderSidebar();
    toast('대화를 열었습니다.');
  }

  /* ---------------- 업무 ---------------- */
  function statusPill(key) {
    return '<span class="status-pill st-' + key + '">' + D.STATUS_MAP[key].label + '</span>';
  }

  function actionBtn(op, label, cls, id) {
    return '<button class="small-btn ' + (cls || '') + '" data-act="task-op" data-op="' + op + '" data-id="' + (id || '') + '">' + label + '</button>';
  }

  function taskActions(t) {
    var b = [];
    if (t.status === 'received') b.push(actionBtn('plan', '계획 수립', 'primary', t.id));
    if (t.status === 'planning') b.push(actionBtn('start', '실행 시작', 'primary', t.id));
    if (t.status === 'running') b.push(actionBtn('stop', '긴급 중지', 'danger', t.id));
    if (t.status === 'awaiting') { b.push(actionBtn('approve', '승인', 'primary', t.id)); b.push(actionBtn('reject', '반려', '', t.id)); }
    if (t.status === 'error') b.push(actionBtn('retry', '재시도', 'primary', t.id));
    if (t.status === 'retry') b.push(actionBtn('start', '실행 재개', 'primary', t.id));
    if (t.status === 'review') b.push(actionBtn('finish', '검수 완료', 'primary', t.id));
    b.push('<button class="small-btn" data-act="open-task" data-id="' + t.id + '">상세</button>');
    return b.join('');
  }

  function renderTasks() {
    var stats = S.taskStats();
    var counts = {};
    S.state.tasks.forEach(function (t) { counts[t.status] = (counts[t.status] || 0) + 1; });

    $('#pipeline').innerHTML = D.STATUS.map(function (s, i) {
      return (i ? '<span class="arw">›</span>' : '') +
        '<span class="pipe-step' + (counts[s.key] ? ' on' : '') + '" title="' + esc(s.hint) + '">' +
          '<span class="n">' + (i + 1) + '</span>' + s.label +
          (counts[s.key] ? ' ' + counts[s.key] : '') +
        '</span>';
    }).join('');

    var list = S.state.tasks.filter(function (t) {
      if (taskFilter === 'active') return t.status !== 'done';
      if (taskFilter === 'done') return t.status === 'done';
      if (taskFilter === 'awaiting') return t.status === 'awaiting';
      if (taskFilter === 'error') return t.status === 'error' || t.status === 'retry';
      return true;
    });

    $('#taskCount').textContent = '표시 ' + list.length + '건 · 전체 ' + S.state.tasks.length + '건';

    if (!list.length) {
      $('#taskList').innerHTML = '<div class="empty" style="grid-column:1/-1"><b>해당하는 업무가 없습니다</b>' +
        (taskFilter === 'active' ? '“+ 새 업무”로 추가하거나 대화에서 “업무 등록: …”이라고 말해 보세요.' : '다른 탭을 눌러 확인해 보세요.') + '</div>';
      return;
    }
    $('#taskList').innerHTML = list.map(function (t) {
      var mod = D.MODULE_MAP[t.module] || D.MODULE_MAP.general;
      return '<article class="task-card" data-act="open-task" data-id="' + t.id + '">' +
        '<div class="task-top">' +
          '<div class="tt">' +
            '<h3 class="task-title">' + esc(t.title) + '</h3>' +
            '<div class="task-meta">' +
              '<span class="tag">' + esc(mod.name) + '</span>' +
              (t.priority !== '보통' ? '<span class="tag">' + esc(t.priority) + '</span>' : '') +
              '<span>' + esc(t.source) + '</span><span>· ' + S.fmtTime(t.createdAt) + '</span>' +
              (t.steps.length ? '<span>· 단계 ' + t.steps.filter(function (s) { return s.done; }).length + '/' + t.steps.length + '</span>' : '') +
            '</div>' +
          '</div>' +
          statusPill(t.status) +
        '</div>' +
        '<div class="progress"><i style="width:' + t.progress + '%"></i></div>' +
        '<div class="task-foot">' +
          '<span class="pct">' + t.progress + '%</span>' +
          '<div class="task-actions">' + taskActions(t) + '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  /* ---------------- 업무 상세 시트 ---------------- */
  function openTask(id) {
    sheetId = id;
    sheetSig = '';
    renderSheet(true);
    $('#sheetBackdrop').hidden = false;
  }
  function closeSheet() {
    sheetId = null;
    sheetMode = 'task';
    sheetSig = '';
    $('#sheetBackdrop').hidden = true;
  }

  function openNewTask() {
    sheetMode = 'new';
    sheetId = null;
    sheetSig = '';
    $('#sheetTitle').textContent = '새 업무';
    $('#sheetBody').innerHTML =
      '<div class="section-label" style="margin-top:0">업무 내용</div>' +
      '<input id="ntTitle" type="text" placeholder="예) 유튜브 쇼츠 대본 작성" style="margin-bottom:10px">' +
      '<textarea id="ntDetail" placeholder="설명·참고 (선택)" style="min-height:64px"></textarea>' +
      '<div class="field-row" style="margin-top:12px">' +
        '<label class="lbl" for="ntModule">모듈</label>' +
        '<select id="ntModule" class="select">' + D.MODULES.map(function (m) {
          return '<option value="' + m.key + '">' + esc(m.name) + '</option>';
        }).join('') + '</select>' +
        '<label class="lbl" for="ntPriority">우선순위</label>' +
        '<select id="ntPriority" class="select"><option>보통</option><option>높음</option><option>낮음</option></select>' +
      '</div>' +
      '<p class="fineprint">등록하면 “지시 접수” 상태가 됩니다. 계획 수립을 누르면 단계가 만들어집니다.</p>' +
      '<div class="btn-row" style="margin-top:14px">' +
        '<button class="btn btn-primary" data-act="create-task" type="button">업무 등록</button>' +
        '<button class="btn btn-ghost" data-act="close-sheet" type="button">취소</button>' +
      '</div>';
    $('#sheetBackdrop').hidden = false;
    setTimeout(function () { var el = $('#ntTitle'); if (el) el.focus(); }, 80);
  }

  function createTask() {
    var titleEl = $('#ntTitle');
    var title = titleEl ? titleEl.value.trim() : '';
    if (!title) { toast('업무 제목을 입력해 주세요.', 'err'); if (titleEl) titleEl.focus(); return; }
    var t = S.addTask({
      title: title,
      detail: $('#ntDetail').value.trim(),
      module: $('#ntModule').value,
      priority: $('#ntPriority').value,
      source: '직접'
    });
    closeSheet();
    switchView('tasks');
    if (t) { toast('업무를 등록했습니다.', 'ok'); openTask(t.id); }
  }

  function renderSheet(force) {
    if (sheetMode === 'history') { renderHistory(); return; }
    if (sheetMode !== 'task' || !sheetId) return;
    var t = S.getTask(sheetId);
    if (!t) { closeSheet(); return; }
    var sig = JSON.stringify(t) + '|' + view;
    if (!force && sig === sheetSig) return;
    sheetSig = sig;

    var mod = D.MODULE_MAP[t.module] || D.MODULE_MAP.general;
    $('#sheetTitle').textContent = t.title.length > 26 ? t.title.slice(0, 26) + '…' : t.title;

    var stepsHtml = t.steps.length
      ? '<div class="steps">' + t.steps.map(function (s, i) {
          return '<div class="step' + (s.done ? ' is-done' : '') + '">' +
            '<span class="step-idx">' + (i + 1) + '</span>' +
            '<span class="step-text">' + esc(s.text) + '</span>' +
            (t.status === 'running'
              ? '<button class="small-btn" data-act="step" data-i="' + i + '">' + (s.done ? '되돌리기' : '완료') + '</button>'
              : (s.done ? '<span class="step-ok">✓</span>' : '')) +
          '</div>';
        }).join('') + '</div>'
      : '<p class="muted">아직 계획이 없습니다. “계획 수립”을 누르면 단계가 만들어집니다.</p>';

    var resultEditable = ['awaiting', 'review', 'done', 'error'].indexOf(t.status) !== -1;

    $('#sheetBody').innerHTML =
      '<div class="detail-status">' + statusPill(t.status) +
        '<span class="tag">' + esc(mod.name) + '</span>' +
        '<span class="tag">우선순위 ' + esc(t.priority) + '</span>' +
      '</div>' +
      (t.detail ? '<p class="desc">' + nl2br(t.detail) + '</p>' : '') +
      '<div class="progress"><i style="width:' + t.progress + '%"></i></div>' +
      '<div class="detail-grid">' +
        '<div class="detail-cell"><span>진행률</span><b>' + t.progress + '%</b></div>' +
        '<div class="detail-cell"><span>예상 비용</span><b>0원</b></div>' +
        '<div class="detail-cell"><span>시작</span><b>' + (t.startedAt ? S.fmtDate(t.startedAt) : '-') + '</b></div>' +
        '<div class="detail-cell"><span>완료</span><b>' + (t.finishedAt ? S.fmtDate(t.finishedAt) : '-') + '</b></div>' +
      '</div>' +

      '<div class="section-label">계획 · 단계 (' + t.steps.filter(function (s) { return s.done; }).length + '/' + t.steps.length + ')</div>' +
      stepsHtml +

      (t.status === 'awaiting'
        ? '<p class="fineprint">모든 단계를 마쳤습니다. 결과물을 확인하고 승인하거나 반려해 주세요.</p>' : '') +

      (t.error ? '<div class="section-label">오류 내용</div><div class="err-box">' + esc(t.error) + '</div>' : '') +

      '<div class="section-label">결과물</div>' +
      (resultEditable
        ? '<textarea id="resultInput" placeholder="결과물·메모를 남겨 두면 검수와 기록에 남습니다.">' + esc(t.result) + '</textarea>' +
          '<div class="btn-row" style="margin-top:7px"><button class="small-btn primary" data-act="save-result">결과물 저장</button></div>'
        : (t.result ? '<div class="result-box">' + nl2br(t.result) + '</div>'
                    : '<p class="muted">실행이 끝난 뒤 결과물을 기록할 수 있습니다.</p>')) +

      '<div class="section-label">실행 기록 (' + t.logs.length + ')</div>' +
      '<div class="logs">' + t.logs.slice().reverse().map(function (l) {
        return '<div class="log"><time>' + S.fmtTime(l.at) + '</time><span>' + esc(l.text) + '</span></div>';
      }).join('') + '</div>' +

      '<div class="detail-actions">' + taskActions(t) +
        '<button class="small-btn danger" data-act="task-op" data-op="delete" style="margin-left:auto">삭제</button>' +
      '</div>';

    $$('.task-actions, .detail-actions').forEach(function (g) {
      $$('[data-act="open-task"]', g).forEach(function (b) { b.remove(); });
    });
  }

  function taskOp(op, idArg) {
    var id = idArg || sheetId;
    var t = S.getTask(id);
    if (!t) return;
    if (op === 'plan') { S.doPlan(t.id); toast('계획을 세웠습니다. 단계를 확인하세요.'); }
    else if (op === 'start') { S.startTask(t.id); toast('실행을 시작했습니다.'); }
    else if (op === 'stop') { S.stopTask(t.id); toast('긴급 중지했습니다.', 'err'); }
    else if (op === 'approve') { S.approve(t.id); toast('승인했습니다. 검수 단계로 넘어갑니다.'); }
    else if (op === 'reject') { S.reject(t.id); toast('반려했습니다. 다시 실행합니다.'); }
    else if (op === 'finish') { S.finishReview(t.id); toast('완료 처리했습니다.', 'ok'); }
    else if (op === 'retry') { S.retryTask(t.id); toast('재시도를 준비했습니다. “실행 재개”를 누르세요.'); }
    else if (op === 'delete') {
      if (window.confirm('이 업무를 삭제할까요? 기록도 함께 사라집니다.')) {
        S.deleteTask(t.id);
        closeSheet();
        toast('업무를 삭제했습니다.');
      }
      return;
    }
    if (sheetId) renderSheet(true);
  }

  /* ---------------- 연결 ---------------- */
  var TAG_LABEL = { ok: '구현 완료', part: '부분 구현', cost: '추가 비용 필요', no: '구현 불가' };

  function renderConnect() {
    var counts = {};
    S.state.tasks.forEach(function (t) { counts[t.module] = (counts[t.module] || 0) + 1; });

    $('#connectNotice').innerHTML =
      '<b>지금 실제로 되는 일</b> — 12개 모듈 모두 <b>업무 등록 · 계획 수립 · 단계 진행 · 기록 · 검수</b>까지 동작합니다. ' +
      'AI 키를 넣으면 요청을 모듈별 업무로 나눕니다. ' +
      '<br><b>되지 않는 일</b> — 메일 발송, 결제, 예약, 파일 자동 업로드 같은 <b>외부 실행</b>은 브라우저만으로는 불가능합니다. ' +
      '아래 표의 필요 조건을 확인하세요.';

    $('#moduleGrid').innerHTML = D.MODULES.map(function (m) {
      var n = counts[m.key] || 0;
      return '<div class="module-card">' +
        '<div class="mc-head">' +
          '<i class="module-icon">' + m.icon + '</i>' +
          '<span class="mc-name">' + esc(m.name) + '</span>' +
          '<span class="mc-badge' + (n ? '' : ' off') + '">' + (n ? n + '건' : '대기') + '</span>' +
        '</div>' +
        '<p>' + esc(m.desc) + '</p>' +
        '<div class="mc-stat"><span>가능: ' + esc(m.local.split('·')[0].trim()) + '</span></div>' +
      '</div>';
    }).join('');

    var body = D.SERVICES.map(function (s) {
      return '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.work) + '</td>' +
        '<td><span class="st-tag ' + s.status + '">' + TAG_LABEL[s.status] + '</span></td>' +
        '<td>' + esc(s.cond) + '</td><td>' + esc(s.cost) + '</td></tr>';
    }).join('');
    $('#serviceTable tbody').innerHTML = body;

    var reviewBody = D.REVIEW.map(function (r) {
      return '<tr><td>' + esc(r.feature) + '</td>' +
        '<td><span class="st-tag ' + r.state + '">' + TAG_LABEL[r.state] + '</span></td>' +
        '<td>' + esc(r.tech) + '</td>' +
        '<td class="' + (r.cost === '0원' ? 'price-free' : '') + '">' + esc(r.cost) + '</td>' +
        '<td>' + esc(r.cond) + '</td></tr>';
    }).join('');
    $('#reviewTable tbody').innerHTML = reviewBody;
  }

  /* ---------------- Google 연결 ---------------- */
  function renderGoogle() {
    var card = $('#googleCard');
    if (!card) return;
    var st = GO.status();
    var badge = $('#googleBadge');
    if (st.connected) {
      badge.textContent = '연결됨';
      badge.className = 'badge badge-live';
    } else if (st.expired) {
      badge.textContent = '만료됨';
      badge.className = 'badge badge-warn';
    } else {
      badge.textContent = '미연결';
      badge.className = 'badge';
    }
    var idInput = $('#googleClientId');
    if (idInput && document.activeElement !== idInput) idInput.value = GO.clientId();
    var steps = $('#googleSteps');
    if (steps && !steps.childNodes.length) {
      steps.innerHTML = GO.setupSteps().map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    }
    $('#googleConnect').textContent = st.connected ? '다시 연결' : 'Google로 연결';
    $('#googleDisconnect').hidden = !st.connected;
    var status = $('#googleStatus');
    if (st.connected) {
      status.textContent = '연결됨' + (st.email ? ' · ' + st.email : '') + ' · 남은 시간 약 ' + st.remainingMin + '분 · 권한: ' +
        (st.scope ? st.scope.split(' ').map(function (s) { return s.split('/').pop(); }).join(', ') : '요청한 범위');
      status.className = 'fineprint ok';
    } else if (st.expired) {
      status.textContent = '액세스 토큰이 만료되었습니다. ‘다시 연결’을 눌러 주세요. (약 1시간마다 갱신 필요)';
      status.className = 'fineprint warn';
    } else if (GO.clientId()) {
      status.textContent = '클라이언트 ID가 저장되어 있습니다. ‘Google로 연결’을 누르면 실제 Google 로그인 창이 열립니다.';
      status.className = 'fineprint';
    } else {
      status.textContent = '클라이언트 ID를 먼저 저장해 주세요. 연결 전에는 Google에 어떤 요청도 보내지 않습니다.';
      status.className = 'fineprint';
    }
    $$('#googleTabs .seg-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.gtab === googleTab); });
    renderGooglePanel();
  }

  function renderGooglePanel() {
    var host = $('#googlePanel');
    if (!host) return;
    if (googleTab === 'gmail') host.innerHTML = gmailPanelHTML();
    else if (googleTab === 'calendar') host.innerHTML = calendarPanelHTML();
    else if (googleTab === 'youtube') host.innerHTML = youtubePanelHTML();
    else host.innerHTML = bloggerPanelHTML();
  }

  function needGoogle() {
    if (GO.status().connected) return true;
    toast('먼저 Google 연결을 해 주세요. 연결 없이는 요청을 보내지 않습니다.', 'err');
    return false;
  }

  function gmailPanelHTML() {
    return '' +
      '<div class="field-row">' +
        '<input id="gmailQuery" type="text" placeholder="검색어 (선택) 예: 네이버, 유튜브" aria-label="메일 검색어">' +
        '<button class="btn btn-primary btn-sm" data-gact="gmail-load" type="button">최근 메일 가져오기</button>' +
        '<button class="btn btn-ghost btn-sm" data-gact="gmail-summary" type="button">AI로 요약</button>' +
      '</div>' +
      '<p class="fineprint">Gmail을 읽기 전용으로 가져옵니다. 네이버 메일은 네이버에서 Gmail로 전달 설정을 켜 두면 함께 보입니다.</p>' +
      '<div id="gmailList" class="gmail-list">' + (gmailCache.length ? gmailRows(gmailCache) : '<p class="muted">‘최근 메일 가져오기’를 누르면 실제 메일함에서 가져옵니다.</p>') + '</div>' +
      '<div id="gmailSummary" class="summary-box" hidden></div>';
  }

  function gmailRows(rows) {
    if (!rows.length) return '<p class="muted">조건에 맞는 메일이 없습니다.</p>';
    return rows.map(function (m) {
      return '<div class="mail-item' + (m.unread ? ' unread' : '') + '">' +
        '<div class="mail-top"><b>' + esc(m.subject) + '</b>' + (m.unread ? '<span class="dot-unread">읽지 않음</span>' : '') + '</div>' +
        '<div class="mail-from">' + esc(m.from) + '</div>' +
        '<div class="mail-snippet">' + esc(m.snippet) + '</div>' +
      '</div>';
    }).join('');
  }

  function calendarPanelHTML() {
    var today = S.eventsOn(S.todayStr());
    return '' +
      '<div class="field-row">' +
        '<button class="btn btn-primary btn-sm" data-gact="cal-today" type="button">오늘 일정</button>' +
        '<button class="btn btn-ghost btn-sm" data-gact="cal-week" type="button">이번 주 일정</button>' +
        '<button class="btn btn-ghost btn-sm" data-gact="cal-sync" type="button">앱의 오늘 일정을 캘린더에 등록</button>' +
      '</div>' +
      '<div id="calList" class="cal-list"><p class="muted">버튼을 누르면 연결된 Google 캘린더의 실제 일정을 읽습니다.</p></div>' +
      '<div class="section-label">앱의 오늘 일정 (' + today.length + ')</div>' +
      (today.length
        ? '<div class="app-event-list">' + today.map(function (e) {
            return '<div class="app-event"><span>' + (e.time ? esc(e.time) : '시간 미정') + '</span><b>' + esc(e.title) + '</b>' +
              (e.gcalId ? '<em class="ok">캘린더 등록됨</em>' : '<button class="small-btn" data-gact="cal-add" data-id="' + e.id + '" type="button">캘린더에 등록</button>') + '</div>';
          }).join('') + '</div>'
        : '<p class="muted">오늘 앱 일정이 없습니다. 홈에서 추가하거나 아래에서 바로 등록하세요.</p>') +
      '<form id="calForm" class="cal-form" onsubmit="return false">' +
        '<div class="field-row"><input id="calTitle" type="text" placeholder="새 일정 제목" aria-label="새 일정 제목">' +
        '<input id="calDate" type="date" aria-label="날짜">' +
        '<input id="calTime" type="time" aria-label="시간">' +
        '<select id="calDur" class="select" aria-label="길이"><option value="30">30분</option><option value="60" selected>1시간</option><option value="120">2시간</option></select></div>' +
        '<div class="btn-row" style="margin-top:8px"><button class="btn btn-primary btn-sm" data-gact="cal-create" type="button">Google 캘린더에 등록</button></div>' +
      '</form>' +
      '<p class="fineprint" id="calStatus">등록 시 실제 캘린더에 추가됩니다. 앱 내부 일정과는 따로 저장됩니다.</p>';
  }

  function youtubePanelHTML() {
    var last = S.state.settings.shortsLast;
    return '' +
      '<p class="desc">쇼츠 스튜디오에서 만든 영상을 제목·설명·공개 상태와 함께 실제 YouTube에 업로드합니다. 업로드 버튼은 영상을 만든 뒤 결과 카드에서 누를 수 있습니다.</p>' +
      (last
        ? '<div class="last-render"><b>최근 렌더링</b><span>' + esc(last.filename) + ' · ' + esc(last.type) + ' · ' + (last.size / 1024 / 1024).toFixed(2) + 'MB · ' + Math.round(last.duration) + '초</span></div>'
        : '<p class="muted">아직 렌더링한 영상이 없습니다.</p>') +
      '<div class="btn-row"><button class="btn btn-primary" data-goto="shorts" type="button">쇼츠 스튜디오 열기</button></div>' +
      '<p class="fineprint">필요 권한: youtube.upload · 무료 쿼터 범위. Google 심사 전 프로젝트에서는 업로드 영상이 비공개로 고정될 수 있습니다.</p>';
  }

  function bloggerPanelHTML() {
    return '' +
      '<div class="field-row">' +
        '<select id="blogSelect" class="select" aria-label="블로그 선택">' +
          '<option value="">블로그 목록을 불러오세요</option>' +
          blogCache.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('') +
        '</select>' +
        '<button class="btn btn-ghost btn-sm" data-gact="blog-load" type="button">내 블로그 불러오기</button>' +
      '</div>' +
      '<input id="blogTitle" type="text" placeholder="글 제목" aria-label="글 제목">' +
      '<textarea id="blogContent" rows="6" placeholder="본문을 적으면 문단으로 나뉘어 발행됩니다." aria-label="글 본문"></textarea>' +
      '<div class="btn-row" style="margin-top:8px"><button class="btn btn-primary btn-sm" data-gact="blog-publish" type="button">블로그에 발행</button></div>' +
      '<p class="fineprint" id="blogStatus">발행은 실제로 공개됩니다. 제목·본문을 확인한 뒤 누르세요.</p>';
  }

  function loadGmail() {
    if (!needGoogle()) {
      var box = $('#gmailList');
      if (box) box.innerHTML = '<div class="err-box">Google 연결이 필요합니다. 위에서 클라이언트 ID를 저장하고 ‘Google로 연결’을 눌러 주세요. 연결 전에는 Gmail에 어떤 요청도 보내지 않습니다.</div>';
      return;
    }
    var q = ($('#gmailQuery') && $('#gmailQuery').value.trim()) || '';
    var btn = $('[data-gact="gmail-load"]');
    if (btn) { btn.disabled = true; btn.textContent = '가져오는 중…'; }
    GO.gmailList({ max: 8, query: q }).then(function (rows) {
      gmailCache = rows;
      var list = $('#gmailList');
      if (list) list.innerHTML = gmailRows(rows);
      toast(rows.length + '통의 메일을 가져왔습니다.', 'ok');
    }).catch(function (err) {
      var list = $('#gmailList');
      if (list) list.innerHTML = '<div class="err-box">' + esc(err.message) + '</div>';
      toast(err.message, 'err');
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '최근 메일 가져오기'; }
    });
  }

  function summarizeMail() {
    if (!gmailCache.length) { toast('먼저 메일을 가져와 주세요.', 'err'); return; }
    if (!AI.hasKey()) { toast('AI 키가 필요합니다. 설정에서 Gemini·ChatGPT·Claude 중 하나를 연결해 주세요.', 'err'); return; }
    var box = $('#gmailSummary');
    box.hidden = false;
    box.textContent = 'AI가 메일을 정리하는 중입니다…';
    var text = '다음은 내 Gmail 최근 메일이다. 중요한 순서로 3줄 이내로 요약하고, 답장이 필요한 메일을 한 줄로 알려 줘.\n' +
      gmailCache.map(function (m, i) { return (i + 1) + ') ' + m.subject + ' / ' + m.from + ' / ' + m.snippet; }).join('\n');
    (window.ChorokiCredits ? window.ChorokiCredits.ask({ text: text }) : AI.ask({ text: text })).then(function (res) {
      box.textContent = res.reply || '요약 결과가 비어 있습니다.';
    }).catch(function (err) {
      box.textContent = '요약 실패 — ' + err.message;
    });
  }

  function renderCalList(items) {
    var list = $('#calList');
    if (!list) return;
    if (!items.length) { list.innerHTML = '<p class="muted">해당 기간에 Google 캘린더 일정이 없습니다.</p>'; return; }
    list.innerHTML = items.map(function (e) {
      var when = e.allDay ? e.start : new Date(e.start);
      var label = e.allDay ? e.start : (isNaN(when.getTime()) ? e.start :
        (when.getMonth() + 1) + '월 ' + when.getDate() + '일 ' + (when.getHours() < 10 ? '0' : '') + when.getHours() + ':' + (when.getMinutes() < 10 ? '0' : '') + when.getMinutes());
      return '<div class="cal-item"><span class="cal-when">' + esc(label) + '</span><b>' + esc(e.title) + '</b>' +
        (e.location ? '<span class="cal-loc">' + esc(e.location) + '</span>' : '') + '</div>';
    }).join('');
  }

  function loadCalendar(days) {
    if (!needGoogle()) {
      var empty = $('#calList');
      if (empty) empty.innerHTML = '<div class="err-box">Google 연결이 필요합니다. ‘Google로 연결’ 후 다시 눌러 주세요. 연결 전에는 캘린더에 요청을 보내지 않습니다.</div>';
      return;
    }
    var list = $('#calList');
    if (list) list.innerHTML = '<p class="muted">Google 캘린더에서 불러오는 중…</p>';
    GO.calendarUpcoming({ days: days, max: 20 }).then(function (items) {
      renderCalList(items);
      toast(items.length + '건의 일정을 불러왔습니다.', 'ok');
    }).catch(function (err) {
      if (list) list.innerHTML = '<div class="err-box">' + esc(err.message) + '</div>';
      toast(err.message, 'err');
    });
  }

  function addAppEventToGoogle(id) {
    if (!needGoogle()) return;
    var ev = S.state.events.filter(function (x) { return x.id === id; })[0];
    if (!ev) return;
    GO.calendarAddEvent({ title: ev.title, date: ev.date, time: ev.time, durationMin: 60, description: '초록이에이전트에서 등록' })
      .then(function (res) {
        S.updateEvent(id, { gcalId: res.id });
        toast('Google 캘린더에 등록했습니다.', 'ok');
        renderGooglePanel();
      }).catch(function (err) { toast(err.message, 'err'); });
  }

  function createCalendarEvent() {
    if (!needGoogle()) return;
    var title = $('#calTitle').value.trim();
    var date = $('#calDate').value || S.todayStr();
    var time = $('#calTime').value;
    if (!title) { toast('일정 제목을 입력해 주세요.', 'err'); return; }
    var status = $('#calStatus');
    if (status) status.textContent = 'Google 캘린더에 등록하는 중…';
    GO.calendarAddEvent({ title: title, date: date, time: time, durationMin: Number($('#calDur').value) || 60 })
      .then(function (res) {
        if (status) { status.textContent = '등록 완료 — ' + (res.htmlLink || 'Google 캘린더'); status.className = 'fineprint ok'; }
        toast('Google 캘린더에 등록했습니다.', 'ok');
        loadCalendar(1);
      }).catch(function (err) {
        if (status) { status.textContent = '등록 실패 — ' + err.message; status.className = 'fineprint err'; }
        toast(err.message, 'err');
      });
  }

  function loadBlogs() {
    if (!needGoogle()) {
      var st0 = $('#blogStatus');
      if (st0) { st0.textContent = 'Google 연결이 필요합니다. 연결 전에는 블로그 목록을 요청하지 않습니다.'; st0.className = 'fineprint err'; }
      return;
    }
    var btn = $('[data-gact="blog-load"]');
    if (btn) { btn.disabled = true; btn.textContent = '불러오는 중…'; }
    GO.bloggerBlogs().then(function (blogs) {
      blogCache = blogs;
      var sel = $('#blogSelect');
      if (sel) sel.innerHTML = blogs.length
        ? blogs.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('')
        : '<option value="">블로그가 없습니다</option>';
      var st = $('#blogStatus');
      if (st) { st.textContent = blogs.length ? blogs.length + '개의 블로그를 찾았습니다.' : '이 계정에 Blogger 블로그가 없습니다. blogger.com에서 먼저 만들어 주세요.'; st.className = 'fineprint'; }
      toast(blogs.length + '개 블로그를 불러왔습니다.', blogs.length ? 'ok' : undefined);
    }).catch(function (err) {
      var st = $('#blogStatus');
      if (st) { st.textContent = '불러오기 실패 — ' + err.message; st.className = 'fineprint err'; }
      toast(err.message, 'err');
    }).then(function () { if (btn) { btn.disabled = false; btn.textContent = '내 블로그 불러오기'; } });
  }

  function publishBlog() {
    if (!needGoogle()) return;
    var sel = $('#blogSelect');
    var blogId = sel ? sel.value : '';
    var title = $('#blogTitle').value.trim();
    var content = $('#blogContent').value.trim();
    if (!blogId) { toast('발행할 블로그를 먼저 불러와 선택해 주세요.', 'err'); return; }
    if (!title || !content) { toast('글 제목과 본문을 모두 적어 주세요.', 'err'); return; }
    if (!window.confirm('‘' + title + '’ 글을 실제 블로그에 발행할까요?\n발행하면 공개되며 되돌리려면 블로그에서 직접 삭제해야 합니다.')) return;
    var st = $('#blogStatus');
    if (st) st.textContent = '발행하는 중…';
    GO.bloggerPublish({ blogId: blogId, title: title, content: content }).then(function (res) {
      if (st) { st.innerHTML = '발행 완료 · <a href="' + esc(res.url) + '" target="_blank" rel="noopener">글 열기</a>'; st.className = 'fineprint ok'; }
      toast('블로그에 발행했습니다.', 'ok');
    }).catch(function (err) {
      if (st) { st.textContent = '발행 실패 — ' + err.message; st.className = 'fineprint err'; }
      toast(err.message, 'err');
    });
  }

  /* ---------------- 설정 ---------------- */
  function renderSettings() {
    var st = S.state;

    var topBadge = $('#aiBadge');
    if (topBadge) {
      if (AI.hasKey()) {
        topBadge.textContent = '연결됨';
        topBadge.className = 'badge badge-live';
        topBadge.title = AI.label() + ' 연결됨';
      } else {
        topBadge.textContent = '로컬 모드';
        topBadge.className = 'badge badge-local';
        topBadge.title = 'AI 키 없이 로컬 규칙으로 동작 중';
      }
    }

    var badge = $('#keyBadge');
    if (badge) {
      if (AI.hasKey()) {
        badge.textContent = '연결됨';
        badge.className = 'badge badge-live';
      } else {
        badge.textContent = '미설정';
        badge.className = 'badge';
      }
    }
    renderProviderTabs();
    $('#autoRun').checked = !!st.settings.autoRun;
    $('#ttsToggle').checked = !!st.settings.tts;
    $('#sttLang').value = st.settings.sttLang;
    $('#storageInfo').textContent = S.storageInfo();

    /* 지침 */
    var ins = st.instructions;
    if (!ins.length) {
      $('#instrList').innerHTML = '<div class="empty"><b>저장된 지침이 없습니다</b>프로젝트별로 “항상 존댓말”, “답은 세 줄 이내” 같은 규칙을 넣어 두세요.</div>';
    } else {
      $('#instrList').innerHTML = ins.map(function (i) {
        return '<div class="list-item">' +
          '<div class="li-body">' +
            '<span class="li-project">' + esc(i.project) + '</span>' +
            '<div class="li-text">' + nl2br(i.text) + '</div>' +
            '<div class="li-meta">' + S.fmtDate(i.updatedAt || i.createdAt) + '</div>' +
          '</div>' +
          '<div class="li-actions">' +
            '<button class="mini-icon" data-act="edit-instr" data-id="' + i.id + '" aria-label="수정" title="수정">✎</button>' +
            '<button class="mini-icon danger" data-act="del-instr" data-id="' + i.id + '" aria-label="삭제" title="삭제">✕</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }
    $('#projectList').innerHTML = S.projects().map(function (p) { return '<option value="' + esc(p) + '">'; }).join('');

    /* 기억 */
    $('#memCount').textContent = st.memories.length;
    if (!st.memories.length) {
      $('#memList').innerHTML = '<div class="empty"><b>저장된 기억이 없습니다</b>대화에서 “기억해: …”라고 말하면 여기에 쌓입니다.</div>';
    } else {
      $('#memList').innerHTML = st.memories.map(function (m) {
        return '<div class="list-item">' +
          '<div class="li-body"><div class="li-text">' + nl2br(m.text) + '</div>' +
            '<div class="li-meta">' + esc(m.source || '직접') + ' · ' + S.fmtDate(m.createdAt) + '</div></div>' +
          '<div class="li-actions"><button class="mini-icon danger" data-act="del-mem" data-id="' + m.id + '" aria-label="삭제" title="삭제">✕</button></div>' +
        '</div>';
      }).join('');
    }

    $('#ttsQuick').setAttribute('aria-pressed', st.settings.tts ? 'true' : 'false');
  }

  /* ---------------- AI 제공자 ---------------- */
  function renderProviderTabs() {
    var host = $('#providerTabs');
    if (!host) return;
    var cur = AI.provider();
    host.innerHTML = AI.ORDER.map(function (p) {
      var d = AI.PROVIDERS[p];
      var has = AI.hasKey(p);
      var sub = p === 'gemini' ? '무료 추천' : (p === 'openai' ? 'OpenAI API' : 'Anthropic API');
      return '<button class="provider-tab' + (p === cur ? ' is-active' : '') + '" data-provider="' + p + '" role="tab" type="button" aria-selected="' + (p === cur) + '">' +
        '<b>' + d.name + '</b>' +
        '<small>' + sub + ' · ' + (has ? '키 저장됨' : '키 없음') + '</small>' +
        (p === cur ? '<i class="pt-dot" aria-hidden="true"></i>' : '') +
      '</button>';
    }).join('');
    renderProviderPanel();
  }

  function renderProviderPanel() {
    var host = $('#providerPanel');
    if (!host) return;
    var p = AI.provider();
    var d = AI.PROVIDERS[p];
    var saved = AI.keyOf(p);
    host.innerHTML =
      '<div class="pp-head">' +
        '<div><b>' + d.title + '</b><span class="pp-cost">' + esc(d.cost) + '</span></div>' +
        '<span class="badge ' + (saved ? 'badge-live' : '') + '">' + (saved ? '키 저장됨' : '키 없음') + '</span>' +
      '</div>' +
      '<p class="desc">' + esc(d.note) + '</p>' +
      '<div class="field-row">' +
        '<input id="aiKey" type="password" placeholder="' + esc(d.keyHint) + '" autocomplete="off" spellcheck="false" aria-label="' + esc(d.name) + ' API 키" value="' + esc(saved) + '">' +
        '<button class="btn btn-ghost btn-sm" data-aiact="toggle" type="button">보기</button>' +
        '<button class="btn btn-primary btn-sm" data-aiact="save" type="button">저장</button>' +
        '<button class="btn btn-ghost btn-sm" data-aiact="test" type="button">연결 테스트</button>' +
        '<button class="btn btn-danger btn-sm" data-aiact="delete" type="button">삭제</button>' +
      '</div>' +
      '<div class="field-row">' +
        '<label class="lbl" for="aiModel">모델</label>' +
        '<input id="aiModel" list="aiModelList" type="text" value="' + esc(AI.modelOf(p)) + '" autocomplete="off" spellcheck="false" aria-label="' + esc(d.name) + ' 모델">' +
        '<datalist id="aiModelList">' + d.models.map(function (m) { return '<option value="' + esc(m) + '">'; }).join('') + '</datalist>' +
        (p === 'gemini' ? '<button class="btn btn-ghost btn-sm" data-aiact="refresh" type="button">모델 목록 새로고침</button>' : '') +
      '</div>' +
      '<p class="fineprint" id="aiStatus">' +
        (saved ? '키가 저장되어 있습니다. 대화 탭에서 ' + esc(d.name) + '가 실제로 답합니다. 키는 내보내기 파일에 포함되지 않습니다.' : '키를 저장하면 대화 탭에서 실제 AI 응답과 업무 자동 분해를 사용합니다.') +
      '</p>' +
      '<p class="fineprint">키 발급: <a href="' + d.docs + '" target="_blank" rel="noopener">' + esc(d.docs.replace(/^https:\/\//, '')) + '</a>' +
        (p === 'openai' ? ' · ChatGPT Plus 구독과 별도로 API 사용료가 부과됩니다.' : '') +
        (p === 'claude' ? ' · 브라우저 직접 호출용 헤더를 사용합니다. 본인 기기에서만 쓰세요.' : '') +
      '</p>';
  }

  /* ---------------- 메시지 처리 ---------------- */
  function scrollChat() {
    var el = $('#chatScroll');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function replyHere(reply, options) {
    S.addChat('assistant', reply, Object.assign({ mode:'local', chips:[] }, options || {}));
    if (S.state.settings.tts) SP.speak(reply);
    renderChat(true);
  }

  function showLocal(text, hint) {
    try {
      var res = NLU.handleLocal(text);
      var unhandled = /AI 엔진 미연결|현재 실행할 수 없습니다/.test(res.reply);
      if (unhandled) {
        replyHere(hint || '이 요청은 AI 연결이 필요해요. 아직 처리하지 않았어요. 일정·할 일 같은 기본 기능은 연결 없이 쓸 수 있어요.', {
          card: { type:'settings' }, chips:['도움말']
        });
        return;
      }
      replyHere(res.reply, { chips:res.chips || [], card:res.card || intentCard(text) });
      if (res.action && res.action.goto) switchView(res.action.goto);
    } catch (err) {
      replyHere('처리하지 못했어요. 새로고침하기 전에 이미 저장됐는지 먼저 확인해 주세요.');
    }
  }

  var koreaClock = new Intl.DateTimeFormat('en-GB', {
    timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  var koreaDay = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'
  });

  function labelGoogleEvent(e, day) {
    if (e.allDay) return '종일 · ' + e.title;
    var start = new Date(e.start);
    if (!Number.isFinite(start.getTime())) return '시간 확인 필요 · ' + e.title;
    var beforeToday = koreaDay.format(start) < day;
    var end = new Date(e.end);
    var finish = Number.isFinite(end.getTime()) && koreaDay.format(end) === day ? '~' + koreaClock.format(end) : '';
    return (beforeToday ? '이전부터 계속' : koreaClock.format(start)) + finish + ' · ' + e.title;
  }

  async function showTodayAgenda() {
    if (!GO.isConnected()) {
      replyHere('구글 달력이 연결되지 않았어요. 아래에 이 앱에 저장된 일정만 보여드려요.', {
        card:{type:'agenda'}, chips:['구글 달력 연결 열어줘']
      });
      return;
    }
    busy = true; busyLabel = '구글 달력의 오늘 일정을 확인하는 중이에요…'; renderChat(true);
    try {
      var day = await GO.calendarDay();
      busy = false; busyLabel = '';
      var g = day.events.length ? day.events.map(function (e) { return labelGoogleEvent(e,day.date); }).join('\n') : '기본 구글 달력에 오늘 일정이 없어요.';
      replyHere('기본 구글 달력 · 오늘 (한국 시간)\n' + g,{card:{type:'agenda'}});
    } catch (err) {
      busy = false; busyLabel = '';
      replyHere('구글 달력을 확인하지 못했어요. 아래에는 이 앱 일정만 보여드려요.', {
        card:{type:'agenda'},chips:GO.isConnected()?['오늘 일정 다시 확인']:['구글 달력 연결 열어줘']
      });
    }
  }

  async function sendMessage(raw) {
    var text = String(raw || '').trim();
    if (!text) return;
    if (busy) { toast('지금 요청을 처리 중이에요. 잠시 뒤 보내 주세요.'); return; }
    if (view !== 'chat') switchView('chat');
    var prior = S.state.chat.slice().reverse().find(function (m) { return m.role === 'user'; });
    S.addChat('user', text);
    renderChat(true);

    var explicitLocal = /^(?:업무|작업|할\s*일)\s*(?:등록|추가|[:：])|^기억해(?:\s|[:：])|^도움말$/.test(text);
    var followRed = /^(?:색(?:은|을)?\s*)?빨간색(?:으로)?(?:\s*(?:넣어|해)\s*줘)?(?:[,.].*)?$/.test(text);
    var previousDraft = followRed && S.state.chat.slice().reverse().find(function (m) { return m.card && m.card.type === 'calendar-draft'; });
    var item = !explicitLocal && window.ChorokiRequests && window.ChorokiRequests.readCalendar(text);
    if (previousDraft && prior && previousDraft.card.draft.source === prior.text) {
      var old = previousDraft.card.draft;
      if (S.state.chat.some(function(m){ return m.card && m.card.type === 'calendar-saved' && m.card.id === old.id; })) {
        replyHere('이미 저장된 일정은 여기서 색을 바꾸지 않았어요. 구글 달력에서 그 일정을 열어 색을 바꿔 주세요.');
        return;
      }
      // Reuse the same preview ID so only one version can be saved.
      item = Object.assign({},old,{ red:true });
    }
    if (item) {
      if (item.error) { replyHere(item.error); return; }
      if (!item.google) {
        var dupe = S.eventsOn(item.date).some(function (e) { return e.time === item.time && e.title === item.title; });
        if (!dupe) S.addEvent(item);
        replyHere((dupe ? '같은 일정이 이 앱에 이미 있어요.' : '이 앱의 일정에 넣었어요. 구글 달력에는 넣지 않았어요.') +
          '\n' + item.date + ' ' + item.time + ' · ' + item.title, { card: { type:'agenda' } });
      } else {
        item.id = item.id || crypto.randomUUID().replace(/-/g,'');
        item.source = text;
        var recur = item.recurrence.includes('BYDAY=') ? '매주 ' + item.recurrence.split('BYDAY=')[1].split(',').map(function (d) {
          return { SU:'일', MO:'월', TU:'화', WE:'수', TH:'목', FR:'금', SA:'토' }[d];
        }).join('·') + '요일' : item.recurrence ? '매일' : '한 번';
        replyHere('“' + item.title + '”을 이렇게 저장할까요?\n첫 일정 ' + item.date + ' ' + item.time +
          ' (한국 시간, 1시간)\n' + recur + (item.alarm ? ' · 시작할 때 알림' : ' · 달력 기본 알림') + (item.red ? ' · 빨간색' : ''),
          { card:{ type:'calendar-draft', draft:item } });
      }
      return;
    }

    if (/^(?:구글\s*(?:달력|캘린더)\s*(?:의|에서)?\s*)?오늘(?:의)?\s*일정(?:[을이은]?)(?:\s*(?:다시\s*)?(?:알려|확인|보기|보여|정리|조회|뭐|봐|있|어때).*)?$/.test(text)) {
      await showTodayAgenda();
      return;
    }
    if (/^구글\s*달력\s*연결\s*열어줘$/.test(text)) {
      replyHere('연결 화면을 열었어요. “Google로 연결”을 눌러 주세요.');
      googleTab = 'calendar';
      switchView('connect');
      return;
    }
    if (explicitLocal || /^내일\s*일정|^(메일\s*확인|업무\s*(현황|보여줘))$/.test(text)) {
      if (/^내일\s*일정/.test(text)) {
        var date = NLU.extractDateTime('내일').date;
        var events = S.eventsOn(date);
        replyHere(events.length ? '이 앱의 내일 일정이에요.\n' + events.map(function(e){return (e.time || '시간 미정')+' · '+e.title;}).join('\n') :
          '이 앱에 저장된 내일 일정이 없어요.', { chips:['오늘 일정 보여줘'] });
      } else showLocal(text);
      return;
    }
    if (/^(?:그림|이미지)\s*(?:만들어|생성)(?:\s*(?:해|줘|주세요))*\s*[:：]?\s*[.!]?$/.test(text)) {
      replyHere('어떤 그림을 만들까요? 예: “그림 만들어 줘: 햇살이 드는 밝은 교회, 세로 화면”.');
      return;
    }
    if (window.ChorokiImages && window.ChorokiImages.isImage(text)) {
      var hosted = window.ChorokiCredits && window.ChorokiCredits.hasHosted();
      if (!hosted && !String(S.state.settings.geminiKey || '').trim()) {
        replyHere('그림을 만드는 기능이 아직 연결되지 않아 생성하지 않았어요. 설정에서 Gemini 연결을 확인해 주세요. 이미지 모델은 요금이 발생할 수 있어요.', { card:{type:'settings'} });
        return;
      }
      busy = true; busyLabel = '그림을 만드는 중이에요…'; renderChat(true);
      try {
        var result = await window.ChorokiImages.generate(text);
        busy = false; busyLabel = '';
        replyHere(result.saved ? '이미지를 만들었어요.' : '이미지를 만들었어요. 이 기기에 보관되지는 않으니 아래에서 파일로 저장해 주세요.',
          { mode:'hosted', card:{type:'generated-image',id:result.id} });
      } catch (err) {
        busy = false; busyLabel = '';
        replyHere(err.message || '이미지를 만들지 못했어요.', { card:{type:'settings'} });
      }
      return;
    }

    if (MO && isMorningRequest(text)) {
      replyHere('아침 제작 도구를 열었어요. 필요한 작업의 “지금 생성”을 눌러 주세요.', {card:{type:'morning'}});
      switchView('morning');
      return;
    }
    if (intentCard(text)) { showLocal(text); return; }
    // Do not apply actions suggested by an AI response. Only explicit,
    // validated commands above or the dedicated forms may change records.
    if (AI.hasKey() || (window.ChorokiCredits && window.ChorokiCredits.hasHosted())) {
      busy = true; busyLabel = '답변을 준비하는 중이에요…'; renderChat(true);
      try {
        var res = await (window.ChorokiCredits ? window.ChorokiCredits.ask({ text:text }) : AI.ask({ text:text }));
        busy = false; busyLabel = '';
        replyHere(res.reply || '답변을 받지 못했어요. 다시 시도해 주세요.', { mode:res.provider || AI.provider() });
      } catch (err) {
        busy = false; busyLabel = '';
        replyHere('AI 답변을 받지 못했어요.\n' + (err.message || '연결을 확인해 주세요.'), { card:{type:'settings'} });
      }
      return;
    }
    showLocal(text);
  }

  async function saveCalendarDraft(id) {
    if (busy || S.state.chat.some(function (m) { return m.card && m.card.type === 'calendar-saved' && m.card.id === id; })) return;
    var message = S.state.chat.slice().reverse().find(function (m) { return m.card && m.card.type === 'calendar-draft' && m.card.draft.id === id; });
    var draft = message && message.card.draft;
    if (!draft) return;
    if (!GO.isConnected()) {
      replyHere('구글 달력에 연결되지 않아 저장하지 않았어요. Google을 연결한 뒤 이 대화에서 저장 버튼을 다시 눌러 주세요.', {card:{type:'connect'}});
      return;
    }
    busy = true; busyLabel = '구글 달력에 저장하는 중이에요…'; renderChat(true);
    try {
      var saved = await GO.calendarAddEvent(Object.assign({durationMin:60},draft));
      if (!saved.id) throw new Error('등록 결과를 확인할 수 없어요.');
      busy = false; busyLabel = '';
      replyHere('구글 달력에 저장했어요: ' + draft.title, {card:{type:'calendar-saved',id:id,url:saved.htmlLink}});
    } catch (err) {
      busy = false; busyLabel = '';
      replyHere('저장 여부를 확인하지 못했어요. 다시 누르기 전에 구글 달력에 이미 있는지 먼저 확인해 주세요.\n' + (err.message || ''), {card:{type:'connect'}});
    }
  }

  /* ---------------- 음성 ---------------- */
  var liveMic = null;

  function startVoice(micEl, inputEl, autoSend) {
    if (!SP.sttSupported()) {
      toast('이 브라우저는 음성 인식을 지원하지 않습니다. Chrome·Edge·Safari에서 사용할 수 있습니다.', 'err');
      return;
    }
    if (SP.isListening()) { SP.stopListen(); return; }
    if (liveMic) liveMic.classList.remove('is-live');
    liveMic = micEl;
    micEl.classList.add('is-live');
    SP.listen({
      lang: S.state.settings.sttLang,
      onInterim: function (t) { inputEl.value = t; },
      onFinal: function (t) {
        micEl.classList.remove('is-live');
        var text = (t || '').trim();
        if (!text) { toast('인식된 말이 없습니다. 다시 말씀해 주세요.'); return; }
        inputEl.value = text;
        if (autoSend) sendMessage(text);
        else { inputEl.focus(); toast('말한 내용을 확인하고 보내기를 눌러 주세요.'); }
      },
      onError: function (msg) {
        micEl.classList.remove('is-live');
        toast(msg, 'err');
      },
      onEnd: function () { micEl.classList.remove('is-live'); }
    });
  }

  /* ---------------- AI · Google 동작 ---------------- */
  function handleAIAction(kind, btn) {
    var p = AI.provider();
    var def = AI.PROVIDERS[p];
    var input = $('#aiKey');
    var status = $('#aiStatus');
    if (kind === 'toggle') {
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? '보기' : '가리기';
      return;
    }
    if (kind === 'save') {
      var v = input ? input.value.trim() : '';
      if (!v) { toast('API 키를 입력해 주세요.', 'err'); return; }
      if (!def.keyPattern.test(v)) {
        toast(def.name + ' API 키 형식이 아닙니다. (' + def.keyHint + ')', 'err');
        return;
      }
      S.setSetting(def.keyField, v);
      if (input) { input.type = 'password'; }
      toast(def.name + ' 키를 이 브라우저에만 저장했습니다.', 'ok');
      renderSettings();
      renderChat(false);
      return;
    }
    if (kind === 'delete') {
      if (!AI.hasKey(p)) { toast('저장된 키가 없습니다.'); return; }
      if (!window.confirm(def.name + ' API 키를 삭제할까요?')) return;
      S.setSetting(def.keyField, '');
      toast('키를 삭제했습니다.');
      renderSettings();
      renderChat(false);
      return;
    }
    if (kind === 'test') {
      if (input && input.value.trim() && input.value.trim() !== AI.keyOf(p)) {
        toast('먼저 키를 저장한 뒤 테스트해 주세요.', 'err');
        return;
      }
      if (!AI.hasKey(p)) { toast('먼저 API 키를 저장해 주세요.', 'err'); return; }
      btn.disabled = true;
      var label = btn.textContent;
      btn.textContent = '확인 중…';
      if (status) { status.textContent = def.name + '에 연결하는 중입니다…'; status.className = 'fineprint'; }
      AI.test(p).then(function (r) {
        if (status) {
          status.textContent = '연결 성공 — ' + r.providerName + ' · ' + r.model + ' · ' + r.ms + 'ms · 응답: “' + (r.text || '').slice(0, 40) + '”';
          status.className = 'fineprint ok';
        }
        toast(def.name + ' 연결에 성공했습니다.', 'ok');
      }).catch(function (err) {
        if (status) { status.textContent = '연결 실패 — ' + err.message; status.className = 'fineprint err'; }
        toast(err.message, 'err');
      }).then(function () { btn.disabled = false; btn.textContent = label; });
      return;
    }
    if (kind === 'refresh') {
      if (!AI.hasKey('gemini')) { toast('먼저 Gemini API 키를 저장해 주세요.', 'err'); return; }
      btn.disabled = true;
      var lbl = btn.textContent;
      btn.textContent = '불러오는 중…';
      AI.listModels().then(function (models) {
        if (!models.length) { toast('사용 가능한 모델이 없습니다.'); return; }
        var list = $('#aiModelList');
        if (list) list.innerHTML = models.map(function (m) { return '<option value="' + esc(m.name) + '">'; }).join('');
        toast(models.length + '개 모델을 불러왔습니다. 모델 칸에서 골라 주세요.', 'ok');
      }).catch(function (err) {
        toast(err.message, 'err');
      }).then(function () { btn.disabled = false; btn.textContent = lbl; });
    }
  }

  function handleGoogleAction(act, btn) {
    if (act === 'gmail-load') { loadGmail(); return; }
    if (act === 'gmail-summary') { summarizeMail(); return; }
    if (act === 'cal-today') { loadCalendar(1); return; }
    if (act === 'cal-week') { loadCalendar(7); return; }
    if (act === 'cal-add') { addAppEventToGoogle(btn.dataset.id); return; }
    if (act === 'cal-create') { createCalendarEvent(); return; }
    if (act === 'blog-load') { loadBlogs(); return; }
    if (act === 'blog-publish') { publishBlog(); return; }
  }

  /* ---------------- 이벤트 바인딩 ---------------- */
  function bind() {
    /* 탭 이동 */
    document.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-goto]');
      if (nav) { switchView(nav.dataset.goto); return; }

      var act = e.target.closest('[data-act]');
      if (!act) return;
      var a = act.dataset.act;
      if (a === 'fill-chat') {
        var simpleInput = $('#chatInput');
        if (simpleInput) { simpleInput.value = act.dataset.text || ''; simpleInput.focus(); }
        return;
      }
      if (a === 'save-calendar-draft') { saveCalendarDraft(act.dataset.id); return; }
      if (a === 'mini-agenda') {
        if (view !== 'chat') switchView('chat');
        sendMessage('오늘 일정 보여줘');
        return;
      }
      if (a === 'open-shorts') { switchView('shorts'); return; }
      if (a === 'open-morning') { switchView('morning'); return; }
      if (a === 'morn-gen') { morningGenerate(act.dataset.id); return; }
      if (a === 'morn-copy') { copyText(MO.buildPrompt(act.dataset.id), '지침을 복사했습니다. ChatGPT에 붙여넣으세요.'); return; }
      if (a === 'morn-copy-out') {
        var mo = MO.output(act.dataset.id);
        if (mo) copyText(mo.text, '생성 결과를 복사했습니다.');
        return;
      }
      if (a === 'morn-check') {
        var ta = $('#mornPaste');
        var pick = $('#mornPick');
        var body = ta ? ta.value.trim() : '';
        if (!body) { toast('검수할 결과를 붙여넣어 주세요.', 'err'); if (ta) ta.focus(); return; }
        lastCheck = MO.check(pick ? pick.value : 'p1', body);
        renderCheckResult(lastCheck);
        refreshMorningStatus();
        return;
      }
      if (a === 'morn-save') {
        if (!lastCheck || !lastCheck.verses.length) { toast('먼저 「검수하기」를 눌러 주세요.', 'err'); return; }
        var refs = lastCheck.verses.map(function (v) { return v.ref; });
        MO.commitVerses(refs);
        refreshVerseBox();
        toast('오늘 쓴 성경 구절 ' + refs.length + '개를 저장했습니다. 내일은 이 구절을 피합니다.', 'ok');
        return;
      }
      if (a === 'morn-reset') {
        if (window.confirm('오늘 앞단 기록(생성 결과·검수·진행 표시)을 모두 지울까요?')) {
          MO.resetToday();
          lastCheck = null;
          renderMorning();
          renderHomeTop();
          toast('오늘 기록을 지웠습니다.');
        }
        return;
      }
      if (a === 'morn-clear-verses') {
        if (window.confirm('최근 사용 성경 구절 기록을 모두 지울까요? 다음 날 중복 방지가 초기화됩니다.')) {
          MO.clearVerses();
          refreshVerseBox();
          toast('구절 기록을 지웠습니다.');
        }
        return;
      }
      if (a === 'open-profile') { switchView('profile'); if (PF) PF.start(); return; }
      if (a === 'open-mail') { googleTab = 'gmail'; switchView('connect'); renderGoogle(); return; }
      if (a === 'open-calendar') { googleTab = 'calendar'; switchView('connect'); renderGoogle(); return; }
      if (a === 'open-history') { openHistory(); return; }
      if (a === 'open-thread') { openThreadNow(act.dataset.id); return; }
      if (a === 'del-thread') {
        if (window.confirm('이 대화 기록을 지울까요? 되돌릴 수 없습니다.')) {
          S.deleteThread(act.dataset.id);
          renderHistory();
          renderSidebar();
          toast('대화 기록을 지웠습니다.');
        }
        return;
      }
      if (a === 'new-chat') { newChatNow(); return; }
      if (a === 'quick-cmd') {
        if (typeof closeAttach === 'function') closeAttach();
        var qt = act.dataset.text || '';
        var inp = $('#chatInput');
        if (qt.slice(-1) === ' ') { if (inp) { inp.value = qt; inp.focus(); } return; }
        if (view !== 'chat') switchView('chat');
        sendMessage(qt);
        return;
      }
      if (a === 'agenda-add') {
        var card = act.closest('.act-card');
        var ti = card ? card.querySelector('.ag-title') : null;
        var tm = card ? card.querySelector('.ag-time') : null;
        var title = ti ? ti.value.trim() : '';
        if (!title) { toast('일정 내용을 입력해 주세요.', 'err'); if (ti) ti.focus(); return; }
        var time = tm ? tm.value : '';
        var dup = S.conflictsOn(S.todayStr(), time);
        S.addEvent({ date: S.todayStr(), time: time, title: title });
        toast(dup.length ? '추가했습니다. 같은 시간에 이미 “' + dup[0].title + '” 일정이 있습니다.' : '일정을 추가했습니다.', 'ok');
        return;
      }

      if (a === 'chip') {
        var text = act.dataset.text;
        if (view !== 'chat') { switchView('chat'); }
        sendMessage(text);
        return;
      }
      if (a === 'toggle-event') { S.toggleEvent(act.dataset.id); return; }
      if (a === 'del-event') { S.deleteEvent(act.dataset.id); toast('일정을 삭제했습니다.'); return; }
      if (a === 'open-task' || act.classList.contains('task-card')) { openTask(act.dataset.id); return; }
      if (a === 'create-task') { createTask(); return; }
      if (a === 'close-sheet') { closeSheet(); return; }
      if (a === 'task-op') { taskOp(act.dataset.op, act.dataset.id); return; }
      if (a === 'step') {
        var idx = parseInt(act.dataset.i, 10);
        S.toggleStep(sheetId, idx);
        renderSheet(true);
        return;
      }
      if (a === 'save-result') {
        var ta = $('#resultInput');
        S.setResult(sheetId, ta ? ta.value : '');
        toast('결과물을 저장했습니다.', 'ok');
        renderSheet(true);
        return;
      }
      if (a === 'edit-instr') {
        var it = S.state.instructions.filter(function (x) { return x.id === act.dataset.id; })[0];
        if (!it) return;
        editingInstr = it.id;
        $('#instrProject').value = it.project;
        $('#instrText').value = it.text;
        $('#instrSubmit').textContent = '수정 완료';
        $('#instrCancel').hidden = false;
        $('#instrText').focus();
        return;
      }
      if (a === 'del-instr') {
        if (window.confirm('이 지침을 삭제할까요?')) { S.deleteInstruction(act.dataset.id); toast('지침을 삭제했습니다.'); }
        return;
      }
      if (a === 'del-mem') {
        if (window.confirm('이 기억을 삭제할까요? 되돌릴 수 없습니다.')) { S.deleteMemory(act.dataset.id); toast('기억을 삭제했습니다.'); }
        return;
      }
    });

    /* 상단 메뉴 · 새 대화 */
    $('#menuBtn').addEventListener('click', toggleSidebar);
    $('#sbClose').addEventListener('click', function () { setDrawer(false); });
    $('#scrim').addEventListener('click', function () { setDrawer(false); });
    $('#sbNewChat').addEventListener('click', newChatNow);
    $('#newChatBtn').addEventListener('click', newChatNow);

    /* 대화 입력 */
    function autoGrow(el) {
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 132) + 'px';
    }
    function submitInput() {
      var input = $('#chatInput');
      var v = input.value.trim();
      if (!v) return;
      if (busy) { toast('지금 요청을 처리 중이에요. 작성한 문장은 그대로 둘게요.'); return; }
      input.value = '';
      autoGrow(input);
      sendMessage(v);
    }
    $('#composerForm').addEventListener('submit', function (e) { e.preventDefault(); submitInput(); });
    $('#chatInput').addEventListener('input', function () { autoGrow(this); });
    $('#chatInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submitInput(); }
    });
    $('#chatMic').addEventListener('click', function () {
      startVoice($('#chatMic'), $('#chatInput'), false);
    });

    /* 첨부·빠른 도구 */
    function closeAttach() {
      var m = $('#attachMenu');
      if (m) m.hidden = true;
      var b = $('#attachBtn');
      if (b) b.setAttribute('aria-expanded', 'false');
    }
    $('#attachBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      var m = $('#attachMenu');
      if (!m) return;
      var open = m.hidden;
      m.hidden = !open;
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      var m = $('#attachMenu');
      if (!m || m.hidden) return;
      if (m.contains(e.target) || e.target.closest('#attachBtn')) return;
      closeAttach();
    });
    $('#chatFiles').addEventListener('change', function () {
      var files = this.files;
      if (!files || !files.length) return;
      var n = files.length;
      if (SH) SH.addFiles(files);
      this.value = '';
      closeAttach();
      S.addChat('user', '이미지 ' + n + '장으로 쇼츠 만들어 줘');
      S.addChat('assistant', '이미지 ' + n + '장을 쇼츠 스튜디오에 넣었습니다.\n제목·자막을 넣고 “렌더링 시작”을 누르면 실제 9:16 영상 파일이 만들어집니다.',
        { mode: 'local', card: { type: 'shorts' } });
      switchView('shorts');
      toast(n + '장을 쇼츠 스튜디오에 넣었습니다.', 'ok');
    });

    /* 업무 필터 */
    $('#taskFilter').addEventListener('click', function (e) {
      var b = e.target.closest('.seg-btn');
      if (!b) return;
      taskFilter = b.dataset.filter;
      $$('.seg-btn', $('#taskFilter')).forEach(function (x) { x.classList.toggle('is-active', x === b); });
      renderTasks();
    });

    /* 새 업무 */
    $('#newTaskBtn').addEventListener('click', openNewTask);

    /* 시트 닫기 */
    $('#sheetClose').addEventListener('click', closeSheet);
    $('#sheetBackdrop').addEventListener('click', function (e) {
      if (e.target === $('#sheetBackdrop')) closeSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#sheetBackdrop').hidden) closeSheet();
    });

    /* AI 제공자 패널 */
    document.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-provider]');
      if (tab) {
        S.setSetting('aiProvider', tab.dataset.provider);
        renderSettings();
        renderChat(false);
        return;
      }
      var aiBtn = e.target.closest('[data-aiact]');
      if (aiBtn) { handleAIAction(aiBtn.dataset.aiact, aiBtn); return; }
      var gTab = e.target.closest('[data-gtab]');
      if (gTab) { googleTab = gTab.dataset.gtab; renderGoogle(); return; }
      var gAct = e.target.closest('[data-gact]');
      if (gAct) { handleGoogleAction(gAct.dataset.gact, gAct); return; }
    });
    document.addEventListener('change', function (e) {
      if (e.target.id === 'aiModel') {
        var p = AI.provider();
        var def = AI.PROVIDERS[p];
        S.setSetting(def.modelField, e.target.value.trim() || def.defaultModel);
        toast('모델을 ' + AI.modelOf(p) + '(으)로 바꿨습니다.');
        renderChat(false);
      }
    });

    /* Google 연결 */
    $('#googleClientSave').addEventListener('click', function () {
      var v = $('#googleClientId').value.trim();
      if (!v) { toast('클라이언트 ID를 입력해 주세요.', 'err'); return; }
      if (!/\.apps\.googleusercontent\.com$/.test(v)) {
        toast('클라이언트 ID 형식이 아닙니다. …apps.googleusercontent.com 으로 끝나야 합니다.', 'err');
        return;
      }
      GO.setClientId(v);
      toast('클라이언트 ID를 저장했습니다.', 'ok');
      renderGoogle();
    });
    $('#googleConnect').addEventListener('click', function () {
      if (!GO.clientId()) { toast('먼저 클라이언트 ID를 저장해 주세요.', 'err'); $('#googleClientId').focus(); return; }
      var btn = this;
      btn.disabled = true;
      var old = btn.textContent;
      btn.textContent = '연결 중…';
      var status = $('#googleStatus');
      if (status) { status.textContent = 'Google 로그인 창을 여는 중입니다… (팝업을 허용해 주세요)'; status.className = 'fineprint'; }
      GO.connect().then(function (st) {
        btn.disabled = false; btn.textContent = old;
        toast('Google에 연결되었습니다' + (st.email ? ' · ' + st.email : ''), 'ok');
        renderGoogle();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = old;
        if (status) { status.textContent = err.message; status.className = 'fineprint err'; }
        toast(err.message, 'err');
        renderGoogle();
      });
    });
    $('#googleDisconnect').addEventListener('click', function () {
      if (!window.confirm('Google 연결을 해제할까요? 액세스 토큰을 지우고 권한을 취소합니다.')) return;
      GO.disconnect();
      toast('Google 연결을 해제했습니다.');
      renderGoogle();
    });

    /* 설정 — 지침 */
    $('#instrForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var project = $('#instrProject').value.trim();
      var text = $('#instrText').value.trim();
      if (!text) { toast('지침 내용을 입력해 주세요.', 'err'); return; }
      if (editingInstr) {
        S.updateInstruction(editingInstr, project, text);
        toast('지침을 수정했습니다.', 'ok');
        resetInstrForm();
      } else {
        S.addInstruction(project || '기본', text);
        toast('지침을 추가했습니다.', 'ok');
        $('#instrText').value = '';
      }
      renderSettings();
    });
    $('#instrCancel').addEventListener('click', resetInstrForm);

    function resetInstrForm() {
      editingInstr = null;
      $('#instrText').value = '';
      $('#instrProject').value = '';
      $('#instrSubmit').textContent = '추가';
      $('#instrCancel').hidden = true;
    }

    /* 설정 — 기억 */
    $('#memAddBtn').addEventListener('click', function () {
      var f = $('#memForm');
      f.hidden = !f.hidden;
      if (!f.hidden) $('#memText').focus();
    });
    $('#memCancel').addEventListener('click', function () { $('#memForm').hidden = true; });
    $('#memForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#memText').value.trim();
      if (!v) { toast('기억할 내용을 입력해 주세요.', 'err'); return; }
      S.addMemory(v, '직접');
      $('#memText').value = '';
      $('#memForm').hidden = true;
      toast('기억을 저장했습니다.', 'ok');
    });

    /* 설정 — 토글 */
    $('#autoRun').addEventListener('change', function () {
      S.setSetting('autoRun', this.checked);
      toast(this.checked ? '자동 실행을 켰습니다. 업무 등록 시 계획까지 세웁니다.' : '자동 실행을 껐습니다.');
    });
    $('#ttsToggle').addEventListener('change', function () {
      S.setSetting('tts', this.checked);
      var q = $('#ttsQuick');
      q.setAttribute('aria-pressed', this.checked ? 'true' : 'false');
      if (this.checked) SP.speak('읽어주기를 켰습니다.');
      else SP.cancel();
    });
    $('#ttsQuick').addEventListener('click', function () {
      var next = !S.state.settings.tts;
      S.setSetting('tts', next);
      $('#ttsToggle').checked = next;
      this.setAttribute('aria-pressed', next ? 'true' : 'false');
      toast(next ? '읽어주기를 켰습니다.' : '읽어주기를 껐습니다.');
      if (next) SP.speak('안녕하세요, 초록이입니다.');
    });
    $('#sttLang').addEventListener('change', function () { S.setSetting('sttLang', this.value); });

    /* 데이터 */
    $('#exportBtn').addEventListener('click', function () {
      var blob = new Blob([S.exportData()], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'choroki-backup-' + S.todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('JSON 파일로 내보냈습니다.', 'ok');
    });
    $('#importBtn').addEventListener('click', function () { $('#importFile').click(); });
    $('#importFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          S.importData(String(reader.result));
          toast('데이터를 가져왔습니다.', 'ok');
          renderSettings();
          renderChat(false);
        } catch (err) {
          toast('가져오기 실패: ' + err.message, 'err');
        }
      };
      reader.readAsText(f);
      this.value = '';
    });
    $('#resetBtn').addEventListener('click', function () {
      if (!window.confirm('모든 데이터(일정·업무·기억·지침·대화)를 지웁니다. 되돌릴 수 없습니다. 계속할까요?')) return;
      if (!window.confirm('마지막 확인입니다. JSON으로 내보내 두셨나요? 지금 지우면 복구할 수 없습니다.')) return;
      S.resetAll();
      if (GO) GO.disconnect();
      toast('초기화했습니다.');
      switchView('chat');
    });
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    bind();
    if (SH) SH.init();
    if (PF) PF.init();

    var st = S.state;
    $('#autoRun').checked = !!st.settings.autoRun;
    $('#ttsToggle').checked = !!st.settings.tts;
    $('#ttsQuick').setAttribute('aria-pressed', st.settings.tts ? 'true' : 'false');
    renderPrompts();
    renderSidebar();

    try {
      if (localStorage.getItem('choroki.sidebar') === 'collapsed') document.body.classList.add('sb-collapsed');
    } catch (e) { /* 무시 */ }

    S.subscribe(function () {
      renderSidebar();
      renderTasks();
      renderConnect();
      if (view === 'settings') renderSettings();
      if (view === 'connect') renderGoogle();
      if (view === 'chat') renderChat(true);
      if (view === 'profile' && PF) PF.render();
      renderSheet(false);
    });

    var startView = '';
    try {
      var qs = new URLSearchParams(location.search);
      startView = qs.get('view') || '';
    } catch (e) { /* 구형 브라우저 */ }
    if (!startView && location.hash) startView = location.hash.replace('#', '');
    if (['chat', 'home', 'morning', 'tasks', 'connect', 'settings', 'shorts', 'profile'].indexOf(startView) === -1) startView = 'chat';
    switchView(startView);
    renderTasks();
    renderConnect();
    renderGoogle();
    renderSettings();
    renderChat(false);
    renderSidebar();

    var sc = $('#chatScroll');
    if (sc) sc.addEventListener('scroll', function () {
      document.body.classList.toggle('scrolled', sc.scrollTop > 4);
    });
    window.addEventListener('resize', function () {
      if (isDesktop()) setDrawer(false);
    });

    window.ChorokiUI = {
      toast: toast,
      switchView: switchView,
      renderChat: renderChat,
      renderGoogle: renderGoogle,
      renderSidebar: renderSidebar,
      openHistory: openHistory,
      newChat: newChatNow,
      setDrawer: setDrawer,
      sendMessage: sendMessage
    };

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 오프라인 캐시는 없어도 동작 */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
