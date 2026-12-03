/* ============================================================
   초록이 CHOROKI — store.js
   모든 데이터는 이 브라우저의 localStorage에만 저장됩니다.
   ============================================================ */
(function (global) {
  'use strict';

  var KEY = 'choroki.state.v1';
  var DATA = global.ChorokiData;
  var listeners = [];

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function dateStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function todayStr() { return dateStr(new Date()); }
  function nowISO() { return new Date().toISOString(); }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtDate(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  var DEFAULT_STATE = {
    version: 2,
    createdAt: null,
    settings: {
      aiProvider: 'gemini',
      geminiKey: '',
      geminiModel: 'gemini-2.5-flash',
      openaiKey: '',
      openaiModel: 'gpt-4o-mini',
      claudeKey: '',
      claudeModel: 'claude-sonnet-4-5',
      googleClientId: '',
      tts: false,
      autoRun: false,
      sttLang: 'ko-KR',
      shorts: { perSlide: 2.8, quality: '1080', motion: 'zoom', volume: 0.8, hook: '', subtitle: '', brand: true },
      shortsLast: null
    },
    events: [],       // {id,date,time,title,done,createdAt}
    tasks: [],        // 업무
    instructions: [], // {id,project,text,createdAt,updatedAt}
    memories: [],     // {id,text,createdAt,source}
    chat: [],         // 지금 열려 있는 대화 {id,role,text,at,card,chips}
    threads: [],      // 지난 대화 보관함 {id,title,at,count,messages[]}
    profile: null     // 내 AI 성향 진단 결과
  };

  var state;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { state = clone(DEFAULT_STATE); state.createdAt = nowISO(); return; }
      var parsed = JSON.parse(raw);
      state = clone(DEFAULT_STATE);
      state = Object.assign(state, parsed);
      state.settings = Object.assign(clone(DEFAULT_STATE.settings), parsed.settings || {});
      state.settings.shorts = Object.assign(clone(DEFAULT_STATE.settings.shorts), (parsed.settings && parsed.settings.shorts) || {});
      ['events', 'tasks', 'instructions', 'memories', 'chat', 'threads'].forEach(function (k) {
        if (!Array.isArray(state[k])) state[k] = [];
      });
      if (state.profile && typeof state.profile !== 'object') state.profile = null;
    } catch (e) {
      state = clone(DEFAULT_STATE);
      state.createdAt = nowISO();
      console.warn('저장된 데이터를 읽지 못해 새로 시작합니다.', e);
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn('저장 실패', e);
      return false;
    }
  }

  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
  }
  function commit() { save(); emit(); }

  /* ---------------- 일정 ---------------- */
  function addEvent(ev) {
    var item = {
      id: uid('ev'),
      date: ev.date || todayStr(),
      time: ev.time || '',
      title: (ev.title || '').trim(),
      done: false,
      createdAt: nowISO()
    };
    if (!item.title) return null;
    state.events.push(item);
    state.events.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.time || '99:99') < (b.time || '99:99') ? -1 : 1;
    });
    commit();
    return item;
  }
  function toggleEvent(id) {
    var ev = state.events.filter(function (x) { return x.id === id; })[0];
    if (!ev) return;
    ev.done = !ev.done;
    commit();
  }
  function updateEvent(id, patch) {
    var ev = state.events.filter(function (x) { return x.id === id; })[0];
    if (!ev) return null;
    Object.keys(patch || {}).forEach(function (k) { ev[k] = patch[k]; });
    commit();
    return ev;
  }
  function deleteEvent(id) {
    state.events = state.events.filter(function (x) { return x.id !== id; });
    commit();
  }
  function eventsOn(date) {
    return state.events.filter(function (e) { return e.date === date; });
  }
  function conflictsOn(date, time) {
    if (!time) return [];
    return state.events.filter(function (e) { return e.date === date && e.time === time; });
  }
  function eventsUpcoming() {
    var t = todayStr();
    return state.events.filter(function (e) { return e.date >= t; });
  }

  /* ---------------- 기억 · 지침 ---------------- */
  function addMemory(text, source) {
    text = (text || '').trim();
    if (!text) return null;
    var dup = state.memories.filter(function (m) { return m.text === text; })[0];
    if (dup) return dup;
    var m = { id: uid('mem'), text: text, source: source || '직접', createdAt: nowISO() };
    state.memories.unshift(m);
    commit();
    return m;
  }
  function deleteMemory(id) {
    state.memories = state.memories.filter(function (m) { return m.id !== id; });
    commit();
  }

  function addInstruction(project, text) {
    project = (project || '기본').trim() || '기본';
    text = (text || '').trim();
    if (!text) return null;
    var item = { id: uid('ins'), project: project, text: text, createdAt: nowISO(), updatedAt: nowISO() };
    state.instructions.unshift(item);
    commit();
    return item;
  }
  function updateInstruction(id, project, text) {
    var it = state.instructions.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    if (project !== undefined && project !== null) it.project = (project.trim() || '기본');
    if (text !== undefined && text !== null) it.text = text.trim();
    it.updatedAt = nowISO();
    commit();
  }
  function deleteInstruction(id) {
    state.instructions = state.instructions.filter(function (x) { return x.id !== id; });
    commit();
  }
  function projects() {
    var set = {};
    state.instructions.forEach(function (i) { set[i.project] = 1; });
    return Object.keys(set);
  }

  /* ---------------- 업무 ---------------- */
  var PLAN_TEMPLATES = {
    general: ['요청 내용을 한 줄로 정리한다', '필요한 모듈을 고른다', '단계별 할 일을 나눈다', '결과를 확인하고 승인을 받는다'],
    dev: ['요구사항을 정리한다', '화면·기능 목록을 만든다', '코드를 작성한다', '동작을 확인한다', '배포하고 기록을 남긴다'],
    design: ['목적과 대상 독자를 정한다', '레퍼런스를 모은다', '시안을 만든다', '색·글자·여백을 점검한다'],
    video: ['주제와 길이를 정한다', '대본을 쓴다', '장면과 자막을 나눈다', '촬영·편집한다', '업로드 정보를 점검한다'],
    music: ['곡의 주제와 분위기를 정한다', '가사·멜로디를 만든다', '음원 파일을 정리한다', '유통 정보를 등록한다'],
    edu: ['수업 목표를 정한다', '자료 목차를 만든다', '활동지를 만든다', '학부모 안내문을 정리한다'],
    life: ['할 일을 나열한다', '필요한 물건·시간을 확인한다', '순서대로 처리한다', '끝난 일을 표시한다'],
    admin: ['공고·요건을 확인한다', '필요 서류를 모은다', '작성한다', '제출하고 접수 결과를 기록한다'],
    startup: ['문제와 고객을 정의한다', '가설을 세운다', '무료로 검증할 방법을 정한다', '결과를 기록하고 다음 단계를 정한다'],
    finance: ['항목을 모은다', '금액을 계산한다', '정산·환급 일정을 확인한다', '결과를 기록한다'],
    research: ['조사 항목을 정한다', '출처를 모은다', '비교표를 만든다', '결론을 정리한다'],
    qa: ['점검 항목을 정한다', '항목별로 확인한다', '오류를 기록한다', '수정 후 다시 확인한다']
  };

  function inferModule(text) {
    var t = (text || '').toLowerCase();
    var best = null, bestScore = 0;
    DATA.MODULE_KEYWORDS.forEach(function (g) {
      var score = 0;
      g.words.forEach(function (w) { if (t.indexOf(w.toLowerCase()) !== -1) score++; });
      if (score > bestScore) { bestScore = score; best = g.key; }
    });
    return best || 'general';
  }

  function planSteps(moduleKey) {
    return (PLAN_TEMPLATES[moduleKey] || PLAN_TEMPLATES.general).map(function (t) {
      return { text: t, done: false };
    });
  }

  function calcProgress(task) {
    var total = task.steps.length;
    var done = task.steps.filter(function (s) { return s.done; }).length;
    switch (task.status) {
      case 'done': return 100;
      case 'review': return 95;
      case 'awaiting': return 88;
      case 'running': return total ? Math.min(85, Math.round(12 + 73 * done / total)) : 15;
      case 'planning': return 8;
      case 'retry': return Math.max(15, task.progress || 15);
      case 'error': return task.progress || 10;
      default: return 3;
    }
  }

  function log(task, text) {
    task.logs = task.logs || [];
    task.logs.push({ at: nowISO(), text: text });
    task.updatedAt = nowISO();
  }

  function addTask(input) {
    var title = (input.title || '').trim();
    if (!title) return null;
    var moduleKey = input.module && DATA.MODULE_MAP[input.module] ? input.module : inferModule(title + ' ' + (input.detail || ''));
    var task = {
      id: uid('t'),
      title: title,
      detail: input.detail || '',
      module: moduleKey,
      priority: input.priority || '보통',
      source: input.source || '직접',
      status: 'received',
      progress: 3,
      steps: Array.isArray(input.steps) && input.steps.length
        ? input.steps.map(function (s) {
            return { text: typeof s === 'string' ? s : s.text, done: false };
          })
        : [],
      result: '',
      error: '',
      cost: 0,
      createdAt: nowISO(),
      startedAt: null,
      finishedAt: null,
      updatedAt: nowISO(),
      logs: [{ at: nowISO(), text: '지시를 접수했습니다.' }]
    };
    state.tasks.unshift(task);
    if (state.settings.autoRun) {
      commit();
      doPlan(task.id, '자동 실행');
      return getTask(task.id);
    }
    commit();
    return task;
  }

  function getTask(id) {
    return state.tasks.filter(function (t) { return t.id === id; })[0] || null;
  }

  function updateTask(id, patch) {
    var t = getTask(id);
    if (!t) return null;
    Object.keys(patch).forEach(function (k) { t[k] = patch[k]; });
    t.updatedAt = nowISO();
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function doPlan(id, sourceLabel) {
    var t = getTask(id);
    if (!t) return null;
    if (t.status !== 'received' && t.status !== 'retry') return t;
    if (!t.steps.length) t.steps = planSteps(t.module);
    t.status = 'planning';
    log(t, '계획을 수립했습니다. (' + t.steps.length + '단계' + (sourceLabel ? ' · ' + sourceLabel : '') + ')');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function startTask(id) {
    var t = getTask(id);
    if (!t) return null;
    if (t.status !== 'planning' && t.status !== 'retry') return t;
    var wasRetry = t.status === 'retry';
    t.status = 'running';
    if (!t.startedAt) t.startedAt = nowISO();
    log(t, wasRetry ? '실행을 재개했습니다.' : '실행을 시작했습니다.');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function toggleStep(id, index) {
    var t = getTask(id);
    if (!t || !t.steps[index]) return null;
    if (t.status !== 'running') return t;
    t.steps[index].done = !t.steps[index].done;
    log(t, (t.steps[index].done ? '완료: ' : '되돌림: ') + t.steps[index].text);
    var allDone = t.steps.length > 0 && t.steps.every(function (s) { return s.done; });
    if (allDone) {
      t.status = 'awaiting';
      log(t, '모든 단계를 마쳤습니다. 승인을 기다립니다.');
    }
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function setResult(id, text) {
    var t = getTask(id);
    if (!t) return null;
    t.result = text;
    log(t, text.trim() ? '결과물을 기록했습니다.' : '결과물을 비웠습니다.');
    commit();
    return t;
  }

  function approve(id) {
    var t = getTask(id);
    if (!t || t.status !== 'awaiting') return t;
    t.status = 'review';
    log(t, '승인했습니다. 검수를 시작합니다.');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function reject(id) {
    var t = getTask(id);
    if (!t || t.status !== 'awaiting') return t;
    t.status = 'running';
    log(t, '승인을 반려했습니다. 다시 작업합니다.');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function finishReview(id) {
    var t = getTask(id);
    if (!t || t.status !== 'review') return t;
    t.status = 'done';
    t.finishedAt = nowISO();
    log(t, '검수를 마치고 완료했습니다.');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function stopTask(id) {
    var t = getTask(id);
    if (!t) return t;
    if (['done', 'error', 'awaiting', 'review'].indexOf(t.status) !== -1) return t;
    t.status = 'error';
    t.error = '사용자가 긴급 중지했습니다.';
    log(t, '긴급 중지 — 실행을 멈췄습니다.');
    commit();
    return t;
  }

  function retryTask(id) {
    var t = getTask(id);
    if (!t || t.status !== 'error') return t;
    t.status = 'retry';
    t.error = '';
    if (!t.steps.length) t.steps = planSteps(t.module);
    log(t, '재시도를 준비했습니다.');
    t.progress = calcProgress(t);
    commit();
    return t;
  }

  function failTask(id, reason) {
    var t = getTask(id);
    if (!t) return t;
    t.status = 'error';
    t.error = reason || '알 수 없는 오류';
    log(t, '오류 발생: ' + t.error);
    commit();
    return t;
  }

  function deleteTask(id) {
    state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
    commit();
  }

  function taskStats() {
    var s = { running: 0, awaiting: 0, done: 0, error: 0, active: 0, total: state.tasks.length };
    state.tasks.forEach(function (t) {
      if (t.status === 'done') s.done++;
      else {
        s.active++;
        if (t.status === 'running' || t.status === 'planning' || t.status === 'retry') s.running++;
        if (t.status === 'awaiting') s.awaiting++;
        if (t.status === 'error') s.error++;
      }
    });
    return s;
  }

  /* ---------------- 대화 ---------------- */
  function addChat(role, text, extra) {
    var msg = { id: uid('c'), role: role, text: text, at: nowISO() };
    if (extra) Object.keys(extra).forEach(function (k) { msg[k] = extra[k]; });
    state.chat.push(msg);
    if (state.chat.length > 300) state.chat = state.chat.slice(-300);
    commit();
    return msg;
  }
  function clearChat() { state.chat = []; commit(); }

  /* 지금 대화를 '대화 기록'에 보관합니다. (저장은 호출한 쪽에서) */
  function archiveCurrent() {
    var msgs = state.chat.slice();
    if (!msgs.length) return null;
    var firstUser = msgs.filter(function (m) { return m.role === 'user'; })[0];
    var seed = firstUser ? firstUser.text : msgs[0].text;
    var title = String(seed || '새 대화').replace(/\s+/g, ' ').trim().slice(0, 44) || '새 대화';
    var th = {
      id: uid('th'),
      title: title,
      at: msgs[msgs.length - 1].at || nowISO(),
      count: msgs.length,
      messages: msgs
    };
    state.threads.unshift(th);
    if (state.threads.length > 30) state.threads = state.threads.slice(0, 30);
    return th;
  }

  /* 새 대화: 지금 대화를 보관하고 빈 대화로 시작 */
  function newChat() {
    var th = archiveCurrent();
    state.chat = [];
    commit();
    return th;
  }

  /* 대화 기록에서 다시 열기: 지금 대화는 보관하고, 고른 대화를 꺼냅니다 */
  function openThread(id) {
    archiveCurrent();
    var idx = -1;
    for (var i = 0; i < state.threads.length; i++) {
      if (state.threads[i].id === id) { idx = i; break; }
    }
    if (idx < 0) { commit(); return null; }
    var th = state.threads.splice(idx, 1)[0];
    state.chat = (th.messages || []).slice();
    commit();
    return th;
  }

  function deleteThread(id) {
    var n = state.threads.length;
    state.threads = state.threads.filter(function (t) { return t.id !== id; });
    if (n !== state.threads.length) { commit(); return true; }
    return false;
  }

  /* ---------------- 설정·데이터 ---------------- */
  function setSetting(key, value) {
    state.settings[key] = value;
    commit();
  }

  function setProfile(profile) {
    state.profile = profile || null;
    commit();
    return state.profile;
  }

  function exportData() {
    var out = clone(state);
    delete out.settings.geminiKey;
    delete out.settings.openaiKey;
    delete out.settings.claudeKey;
    out.exportedAt = nowISO();
    out.app = '초록이 CHOROKI';
    return JSON.stringify(out, null, 2);
  }

  function importData(jsonText) {
    var parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') throw new Error('형식이 올바르지 않습니다.');
    if (!Array.isArray(parsed.tasks) && !Array.isArray(parsed.memories) && !Array.isArray(parsed.instructions)) {
      throw new Error('초록이 내보내기 파일이 아닙니다.');
    }
    var keepKey = state.settings.geminiKey;
    var keepOpen = state.settings.openaiKey;
    var keepClaude = state.settings.claudeKey;
    state = Object.assign(clone(DEFAULT_STATE), parsed);
    state.settings = Object.assign(clone(DEFAULT_STATE.settings), parsed.settings || {});
    state.settings.shorts = Object.assign(clone(DEFAULT_STATE.settings.shorts), (parsed.settings && parsed.settings.shorts) || {});
    state.settings.geminiKey = keepKey;
    state.settings.openaiKey = keepOpen;
    state.settings.claudeKey = keepClaude;
    ['events', 'tasks', 'instructions', 'memories', 'chat'].forEach(function (k) {
      if (!Array.isArray(state[k])) state[k] = [];
    });
    commit();
  }

  function resetAll() {
    state = clone(DEFAULT_STATE);
    state.createdAt = nowISO();
    commit();
  }

  function storageInfo() {
    try {
      var bytes = new Blob([localStorage.getItem(KEY) || '']).size;
      return (bytes / 1024).toFixed(1) + ' KB 사용';
    } catch (e) { return ''; }
  }

  load();

  global.ChorokiStore = {
    get state() { return state; },
    subscribe: function (fn) { listeners.push(fn); },
    emit: emit,
    todayStr: todayStr,
    dateStr: dateStr,
    nowISO: nowISO,
    fmtTime: fmtTime,
    fmtDate: fmtDate,
    uid: uid,
    addEvent: addEvent,
    toggleEvent: toggleEvent,
    updateEvent: updateEvent,
    deleteEvent: deleteEvent,
    eventsOn: eventsOn,
    conflictsOn: conflictsOn,
    eventsUpcoming: eventsUpcoming,
    addMemory: addMemory,
    deleteMemory: deleteMemory,
    addInstruction: addInstruction,
    updateInstruction: updateInstruction,
    deleteInstruction: deleteInstruction,
    projects: projects,
    addTask: addTask,
    getTask: getTask,
    updateTask: updateTask,
    doPlan: doPlan,
    startTask: startTask,
    toggleStep: toggleStep,
    setResult: setResult,
    approve: approve,
    reject: reject,
    finishReview: finishReview,
    stopTask: stopTask,
    retryTask: retryTask,
    failTask: failTask,
    deleteTask: deleteTask,
    taskStats: taskStats,
    planSteps: planSteps,
    inferModule: inferModule,
    addChat: addChat,
    clearChat: clearChat,
    newChat: newChat,
    openThread: openThread,
    deleteThread: deleteThread,
    setSetting: setSetting,
    setProfile: setProfile,
    exportData: exportData,
    importData: importData,
    resetAll: resetAll,
    storageInfo: storageInfo,
    calcProgress: calcProgress
  };
})(window);
