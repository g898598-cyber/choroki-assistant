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
  var G = window.ChorokiGemini;
  var CH = window.ChorokiCharacter;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var view = 'home';
  var taskFilter = 'active';
  var sheetId = null;
  var sheetMode = 'task';
  var sheetSig = '';
  var editingInstr = null;
  var busy = false;
  var toastTimer = null;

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

  /* ---------------- 네비게이션 ---------------- */
  function switchView(name) {
    view = name;
    $$('.view').forEach(function (v) { v.classList.toggle('is-active', v.dataset.view === name); });
    $$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.dataset.goto === name); });
    var el = $('#view-' + name);
    if (el) el.scrollTop = 0;
    if (name === 'chat') { renderChat(true); setTimeout(function () { $('#chatInput').focus(); }, 60); }
    if (name === 'settings') renderSettings();
  }

  /* ---------------- 홈 ---------------- */
  function renderHome() {
    var st = S.state;
    var today = S.todayStr();
    var evs = S.eventsOn(today);
    var stats = S.taskStats();
    var hour = new Date().getHours();
    var greet = hour < 5 ? '늦은 시간에도 반갑습니다' : hour < 12 ? '좋은 아침입니다' : hour < 18 ? '좋은 오후입니다' : '좋은 저녁입니다';
    $('#greetLine').textContent = greet;

    var left = evs.filter(function (e) { return !e.done; }).length;
    $('#heroSummary').textContent = evs.length
      ? '오늘 일정 ' + evs.length + '개 중 ' + left + '개가 남았습니다. ' +
        (stats.awaiting ? '승인을 기다리는 업무가 ' + stats.awaiting + '건 있습니다.' : '진행 중 업무 ' + stats.running + '건.')
      : '오늘 등록된 일정이 없습니다. 아래에 바로 추가하거나 말로 등록해 보세요.';

    $('#heroStats').innerHTML =
      '<div class="stat"><b>' + stats.running + '</b><span>진행 중 업무</span></div>' +
      '<div class="stat warn"><b>' + stats.awaiting + '</b><span>승인 대기</span></div>' +
      '<div class="stat done"><b>' + stats.done + '</b><span>완료</span></div>';

    /* 오늘 일정 */
    $('#eventCount').textContent = evs.length;
    if (!evs.length) {
      $('#eventList').innerHTML = '<div class="empty"><b>오늘 일정이 없습니다</b>“내일 오후 3시 회의 일정 추가”처럼 말해 보세요.</div>';
    } else {
      $('#eventList').innerHTML = evs.map(function (e) {
        var soon = false;
        if (e.time && !e.done) {
          var now = new Date();
          var t = new Date(today + 'T' + e.time + ':00');
          var diff = (t - now) / 60000;
          soon = diff >= -5 && diff <= 60;
        }
        return '<div class="event-item' + (e.done ? ' is-done' : '') + '">' +
          '<button class="check" role="checkbox" aria-checked="' + (e.done ? 'true' : 'false') + '" ' +
            'data-act="toggle-event" data-id="' + e.id + '" aria-label="' + esc(e.title) + ' 완료 표시">' +
            '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.5 17 19 7"/></svg>' +
          '</button>' +
          '<div class="event-body">' +
            '<div class="event-title">' + esc(e.title) + '</div>' +
            '<div class="event-time">' + (e.time ? esc(e.time) : '시간 미정') +
              (soon ? '<span class="event-time-now">곧</span>' : '') + '</div>' +
          '</div>' +
          '<button class="event-del" data-act="del-event" data-id="' + e.id + '" aria-label="일정 삭제" title="삭제">×</button>' +
        '</div>';
      }).join('');
    }

    /* 업무 현황 */
    $('#statusStrip').innerHTML =
      '<div class="pill-stat running"><b>' + stats.running + '</b><span>진행 중</span></div>' +
      '<div class="pill-stat awaiting"><b>' + stats.awaiting + '</b><span>승인 대기</span></div>' +
      '<div class="pill-stat"><b>' + stats.total + '</b><span>전체 업무</span></div>';

    var active = st.tasks.filter(function (t) { return t.status !== 'done'; }).slice(0, 3);
    if (!active.length) {
      $('#homeTaskList').innerHTML = '<div class="empty"><b>진행 중인 업무가 없습니다</b>대화 탭에서 “업무 등록: …”이라고 말해 보세요.</div>';
    } else {
      $('#homeTaskList').innerHTML = active.map(function (t) {
        var stt = D.STATUS_MAP[t.status];
        return '<button class="mini-task" data-act="open-task" data-id="' + t.id + '">' +
          '<div class="mt-body">' +
            '<div class="mt-title">' + esc(t.title) + '</div>' +
            '<div class="mt-meta">' + stt.label + ' · ' + D.MODULE_MAP[t.module].name + ' · ' + t.progress + '%</div>' +
            '<div class="mini-bar"><i style="width:' + t.progress + '%"></i></div>' +
          '</div>' +
        '</button>';
      }).join('');
    }

    var note = $('#reviewNote');
    if (stats.awaiting || stats.error) {
      note.hidden = false;
      note.textContent = (stats.awaiting ? '승인 대기 ' + stats.awaiting + '건' : '') +
        (stats.awaiting && stats.error ? ' · ' : '') + (stats.error ? '오류 ' + stats.error + '건' : '') +
        ' — 업무 탭에서 확인하세요.';
    } else { note.hidden = true; }
  }

  function renderShortcuts() {
    $('#shortcuts').innerHTML = D.SHORTCUTS.map(function (s) {
      return '<a class="shortcut" href="' + s.url + '" target="_blank" rel="noopener">' +
        '<i>' + s.icon + '</i><span>' + esc(s.name) + '</span></a>';
    }).join('');
    $('#quickChips').innerHTML = [
      '오늘 일정 보여줘',
      '내일 오전 10시 회의 일정 추가',
      '업무 등록: 유튜브 쇼츠 대본 작성',
      '업무 현황'
    ].map(function (c) {
      return '<button class="chip" data-act="chip" data-text="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
  }

  /* ---------------- 대화 ---------------- */
  function bubble(m) {
    var mode = '';
    if (m.role === 'assistant') {
      mode = '<span class="msg-mode">' + (m.mode === 'gemini' ? 'Gemini' : m.mode === 'local' ? '로컬 규칙' : '초록이') + '</span>';
    }
    var chips = '';
    if (m.role === 'assistant' && m.chips && m.chips.length) {
      chips = '<div class="msg-chips">' + m.chips.map(function (c) {
        return '<button class="msg-chip" data-act="chip" data-text="' + esc(c) + '">' + esc(c) + '</button>';
      }).join('') + '</div>';
    }
    return '<div class="msg ' + m.role + '">' +
      '<div class="bubble">' + nl2br(m.text) + '</div>' +
      '<div class="msg-meta">' + mode + '<span class="msg-time">' + S.fmtTime(m.at) + '</span></div>' +
      chips +
    '</div>';
  }

  function renderChat(scroll) {
    var el = $('#chatScroll');
    if (!el) return;
    var msgs = S.state.chat;
    var html = '';
    if (!msgs.length) {
      html =
        '<div class="chat-welcome">' +
          '<div class="cw-art" id="chatCharacter"></div>' +
          '<h3>무엇이든 말씀해 주세요</h3>' +
          '<p>' + (G.hasKey()
            ? 'Gemini가 연결되어 자유롭게 대화하고 요청을 업무로 나눌 수 있습니다.'
            : '지금은 AI 키 없이 <b>로컬 규칙</b>으로 일정·업무·기억을 처리합니다.<br>자유로운 대화는 설정에서 Gemini 무료 키를 넣으면 켜집니다.') + '</p>' +
          '<div class="cw-chips">' +
            ['오늘 일정 보여줘', '업무 등록: 유튜브 쇼츠 대본 작성', '기억해: 나는 아침형', '도움말'].map(function (c) {
              return '<button class="chip" data-act="chip" data-text="' + esc(c) + '">' + esc(c) + '</button>';
            }).join('') +
          '</div>' +
        '</div>';
    } else {
      html = msgs.map(bubble).join('');
    }
    if (busy) {
      html += '<div class="msg assistant"><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div></div>';
    }
    el.innerHTML = html;
    if ($('#chatCharacter')) CH.mount($('#chatCharacter'), { halo: true });
    $('#chatMode').textContent = G.hasKey()
      ? 'Gemini · ' + G.getModel() + ' · 무료 등급'
      : '로컬 규칙 엔진 · 무료';
    if (scroll !== false) el.scrollTop = el.scrollHeight;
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

  /* ---------------- 설정 ---------------- */
  function renderSettings() {
    var st = S.state;

    var topBadge = $('#aiBadge');
    if (topBadge) {
      if (G.hasKey()) {
        topBadge.textContent = '연결됨';
        topBadge.className = 'badge badge-live';
        topBadge.title = 'Gemini 연결됨 · ' + G.getModel();
      } else {
        topBadge.textContent = '로컬 모드';
        topBadge.className = 'badge badge-local';
        topBadge.title = 'AI 키 없이 로컬 규칙으로 동작 중';
      }
    }

    var badge = $('#keyBadge');
    if (G.hasKey()) {
      badge.textContent = '연결됨';
      badge.className = 'badge badge-live';
    } else {
      badge.textContent = '미설정';
      badge.className = 'badge';
    }
    if (document.activeElement !== $('#geminiModel')) $('#geminiModel').value = st.settings.geminiModel;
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

    $('#keyStatus').textContent = G.hasKey()
      ? '키가 저장되어 있습니다. 대화 탭에서 Gemini가 실제로 답합니다. 키는 내보내기 파일에 포함되지 않습니다.'
      : '키를 저장하면 대화 탭에서 실제 AI 응답과 업무 자동 분해를 사용합니다.';

    $('#ttsQuick').setAttribute('aria-pressed', st.settings.tts ? 'true' : 'false');
  }

  /* ---------------- 메시지 처리 ---------------- */
  function scrollChat() {
    var el = $('#chatScroll');
    if (el) el.scrollTop = el.scrollHeight;
  }

  function sendMessage(raw) {
    var text = String(raw || '').trim();
    if (!text || busy) return;
    S.addChat('user', text);
    if (view === 'chat') renderChat(true);

    if (G.hasKey()) {
      busy = true;
      if (view === 'chat') renderChat(true);
      G.ask({ text: text }).then(function (res) {
        busy = false;
        var added = { tasks: 0, events: 0, memories: 0 };
        res.tasks.forEach(function (t) {
          S.addTask({ title: t.title, module: t.module, priority: t.priority, steps: t.steps, source: 'Gemini' });
          added.tasks++;
        });
        res.events.forEach(function (e) { if (S.addEvent(e)) added.events++; });
        res.memories.forEach(function (m) { if (S.addMemory(m, 'Gemini')) added.memories++; });

        var extra = [];
        if (added.tasks) extra.push('업무 ' + added.tasks + '건을 업무 탭에 등록했습니다.');
        if (added.events) extra.push('일정 ' + added.events + '건을 등록했습니다.');
        if (added.memories) extra.push('기억 ' + added.memories + '건을 저장했습니다.');

        var reply = (res.reply || '요청을 처리했습니다.') + (extra.length ? '\n\n' + extra.join('\n') : '');
        S.addChat('assistant', reply, { mode: 'gemini', chips: extra.length ? ['업무 현황', '오늘 일정 보여줘'] : ['도움말'] });
        if (S.state.settings.tts) SP.speak(res.reply || '처리했습니다.');
        if (view === 'chat') { renderChat(true); }
      }).catch(function (err) {
        busy = false;
        var res = null;
        try { res = NLU.handleLocal(text); } catch (e) { res = { reply: '처리에 실패했습니다. 다시 시도해 주세요.', chips: [] }; }
        var msg = 'AI 호출에 실패했습니다 — ' + err.message +
          '\n대신 로컬 규칙으로 처리했습니다.\n\n' + res.reply;
        S.addChat('assistant', msg, { mode: 'local', chips: res.chips || [] });
        if (S.state.settings.tts) SP.speak(res.reply);
        if (view === 'chat') renderChat(true);
      });
      return;
    }

    /* 로컬 규칙 모드 */
    var res;
    try { res = NLU.handleLocal(text); }
    catch (e) { res = { reply: '명령을 처리하지 못했습니다. 다른 표현으로 다시 말씀해 주세요.', chips: ['도움말'] }; }
    S.addChat('assistant', res.reply, { mode: 'local', chips: res.chips || [] });
    if (S.state.settings.tts) SP.speak(res.reply);
    if (view === 'chat') renderChat(true);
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
      },
      onError: function (msg) {
        micEl.classList.remove('is-live');
        toast(msg, 'err');
      },
      onEnd: function () { micEl.classList.remove('is-live'); }
    });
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

    /* 홈 명령 */
    $('#commandForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#commandInput').value.trim();
      if (!v) return;
      $('#commandInput').value = '';
      sendMessage(v);
      switchView('chat');
    });
    $('#commandMic').addEventListener('click', function () {
      startVoice($('#commandMic'), $('#commandInput'), true);
    });

    /* 대화 */
    $('#chatSend').addEventListener('click', function () {
      var v = $('#chatInput').value.trim();
      if (!v) return;
      $('#chatInput').value = '';
      sendMessage(v);
    });
    $('#chatInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        var v = $('#chatInput').value.trim();
        if (!v) return;
        $('#chatInput').value = '';
        sendMessage(v);
      }
    });
    $('#chatMic').addEventListener('click', function () {
      startVoice($('#chatMic'), $('#chatInput'), true);
    });
    $('#chatClear').addEventListener('click', function () {
      if (!S.state.chat.length) { toast('대화가 비어 있습니다.'); return; }
      if (window.confirm('대화 기록을 모두 지울까요? 일정·업무·기억은 그대로 남습니다.')) {
        S.clearChat(); renderChat(); toast('대화를 지웠습니다.');
      }
    });

    /* 홈 일정 추가 */
    $('#addEventBtn').addEventListener('click', function () {
      var box = $('#eventAdd');
      box.hidden = !box.hidden;
      if (!box.hidden) $('#evTitle').focus();
    });
    $('#evCancel').addEventListener('click', function () { $('#eventAdd').hidden = true; });
    $('#evSave').addEventListener('click', saveEventForm);
    $('#evTitle').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveEventForm(); } });

    function saveEventForm() {
      var title = $('#evTitle').value.trim();
      if (!title) { toast('일정 내용을 입력해 주세요.', 'err'); $('#evTitle').focus(); return; }
      var time = $('#evTime').value;
      var dup = S.conflictsOn(S.todayStr(), time);
      S.addEvent({ date: S.todayStr(), time: time, title: title });
      $('#evTitle').value = '';
      $('#evTime').value = '';
      $('#eventAdd').hidden = true;
      toast(dup.length ? '추가했습니다. 같은 시간에 이미 “' + dup[0].title + '” 일정이 있습니다.' : '일정을 추가했습니다.', 'ok');
    }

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

    /* 설정 — AI 키 */
    $('#keyToggle').addEventListener('click', function () {
      var inp = $('#geminiKey');
      inp.type = inp.type === 'password' ? 'text' : 'password';
      this.textContent = inp.type === 'password' ? '보기' : '가리기';
    });
    $('#keySave').addEventListener('click', function () {
      var v = $('#geminiKey').value.trim();
      if (!v) { toast('API 키를 입력해 주세요.', 'err'); return; }
      if (!/^AIza[0-9A-Za-z_\-]{20,}$/.test(v)) {
        toast('Gemini API 키 형식이 아닙니다. (AIza로 시작)', 'err');
        return;
      }
      S.setSetting('geminiKey', v);
      $('#geminiKey').value = v;
      $('#geminiKey').type = 'password';
      $('#keyToggle').textContent = '보기';
      toast('키를 이 브라우저에만 저장했습니다.', 'ok');
      renderSettings();
      renderChat(false);
    });
    $('#keyDelete').addEventListener('click', function () {
      if (!G.hasKey()) { toast('저장된 키가 없습니다.'); return; }
      if (window.confirm('저장된 API 키를 삭제할까요?')) {
        S.setSetting('geminiKey', '');
        $('#geminiKey').value = '';
        toast('키를 삭제했습니다.');
        renderSettings();
        renderChat(false);
      }
    });
    $('#keyTest').addEventListener('click', function () {
      var btn = this;
      var typed = $('#geminiKey').value.trim();
      if (typed && typed !== S.state.settings.geminiKey) {
        toast('먼저 키를 저장한 뒤 테스트해 주세요.', 'err');
        return;
      }
      if (!G.hasKey()) { toast('먼저 API 키를 저장해 주세요.', 'err'); return; }
      btn.disabled = true; btn.textContent = '확인 중…';
      $('#keyStatus').textContent = 'Gemini에 연결하는 중입니다…';
      G.test().then(function (r) {
        $('#keyStatus').textContent = '연결 성공 — ' + r.model + ' · ' + r.ms + 'ms · 응답: “' + (r.text || '').slice(0, 40) + '”';
        toast('AI 연결에 성공했습니다.', 'ok');
      }).catch(function (err) {
        $('#keyStatus').textContent = '연결 실패 — ' + err.message;
        toast(err.message, 'err');
      }).then(function () {
        btn.disabled = false; btn.textContent = '연결 테스트';
      });
    });
    $('#modelRefresh').addEventListener('click', function () {
      var btn = this;
      if (!G.hasKey()) { toast('먼저 API 키를 저장해 주세요.', 'err'); return; }
      btn.disabled = true; btn.textContent = '불러오는 중…';
      G.listModels().then(function (models) {
        if (!models.length) { toast('사용 가능한 모델이 없습니다.'); return; }
        var cur = S.state.settings.geminiModel;
        var has = models.some(function (m) { return m.name === cur; });
        $('#geminiModel').innerHTML = models.map(function (m) {
          return '<option value="' + esc(m.name) + '">' + esc(m.name) + '</option>';
        }).join('');
        if (has) $('#geminiModel').value = cur;
        else { S.setSetting('geminiModel', models[0].name); $('#geminiModel').value = models[0].name; }
        toast(models.length + '개 모델을 불러왔습니다.', 'ok');
      }).catch(function (err) {
        toast(err.message, 'err');
      }).then(function () { btn.disabled = false; btn.textContent = '모델 목록 새로고침'; });
    });
    $('#geminiModel').addEventListener('change', function () {
      S.setSetting('geminiModel', this.value);
      toast('모델을 ' + this.value + '(으)로 변경했습니다.');
      renderChat(false);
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
      $('#geminiKey').value = '';
      toast('초기화했습니다.');
      switchView('home');
    });
  }

  /* ---------------- 초기화 ---------------- */
  function init() {
    CH.mount($('#heroArt'), { halo: true });
    renderShortcuts();
    bind();

    var st = S.state;
    $('#geminiKey').value = st.settings.geminiKey || '';
    $('#geminiModel').value = st.settings.geminiModel;
    $('#autoRun').checked = !!st.settings.autoRun;
    $('#ttsToggle').checked = !!st.settings.tts;
    $('#ttsQuick').setAttribute('aria-pressed', st.settings.tts ? 'true' : 'false');

    S.subscribe(function () {
      renderHome();
      renderTasks();
      renderConnect();
      if (view === 'settings') renderSettings();
      if (view === 'chat') renderChat(true);
      renderSheet(false);
    });

    switchView('home');
    renderHome();
    renderTasks();
    renderConnect();
    renderSettings();
    renderChat(false);

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 오프라인 캐시는 없어도 동작 */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
