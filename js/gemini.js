/* ============================================================
   초록이 CHOROKI — gemini.js
   사용자가 설정에 넣은 Gemini 무료 API 키로만 호출합니다.
   키는 이 브라우저의 localStorage에만 있고, Google API 외에는 어디로도 보내지 않습니다.
   ============================================================ */
(function (global) {
  'use strict';

  var BASE = 'https://generativelanguage.googleapis.com/v1beta';
  var S = global.ChorokiStore;
  var D = global.ChorokiData;

  var MODULE_KEYS = D.MODULES.map(function (m) { return m.key; });

  function getKey() {
    return (S.state.settings.geminiKey || '').trim();
  }
  function getModel() {
    return S.state.settings.geminiModel || 'gemini-2.5-flash';
  }
  function hasKey() { return !!getKey(); }

  function systemPrompt() {
    var today = new Date();
    var w = ['일', '월', '화', '수', '목', '금', '토'][today.getDay()];
    var dateLine = today.getFullYear() + '-' + (today.getMonth() + 1 < 10 ? '0' : '') + (today.getMonth() + 1) + '-' +
      (today.getDate() < 10 ? '0' : '') + today.getDate();
    var lines = [
      '너는 "초록이"라는 이름의 개인 AI 비서다. 사용자의 일정·업무·기억을 돕는다.',
      '오늘은 ' + dateLine + ' ' + w + '요일 (Asia/Seoul)이다.',
      '규칙:',
      '- 항상 한국어로, 짧고 분명하게 답한다. 이모지는 쓰지 않는다.',
      '- 실제로 하지 않은 일을 했다고 말하지 않는다. 이 앱은 메일 발송·결제·예약·파일 업로드를 실행할 수 없다.',
      '- 실행 가능한 요청은 tasks로 나눈다. 업무는 2~6단계의 구체적 행동으로 쓴다.',
      '- 앞으로 계속 기억할 가치가 있는 사실만 memories에 넣는다.',
      '- 날짜가 있는 일정은 events에 넣는다. date는 YYYY-MM-DD, time은 24시간 HH:MM(없으면 빈 문자열).',
      '- module은 다음 중 하나: ' + MODULE_KEYS.join(', ') + '.'
    ];
    var ins = S.state.instructions.slice(0, 20);
    if (ins.length) {
      lines.push('사용자가 정한 지침:');
      ins.forEach(function (i) { lines.push('- [' + i.project + '] ' + i.text); });
    }
    var mems = S.state.memories.slice(0, 25);
    if (mems.length) {
      lines.push('사용자에 대해 알고 있는 것:');
      mems.forEach(function (m) { lines.push('- ' + m.text); });
    }
    lines.push('출력은 아래 JSON 하나만. 다른 텍스트 금지.');
    lines.push('{"reply":"사용자에게 보여줄 답변","tasks":[{"title":"업무 제목","module":"general","priority":"보통","steps":["단계1","단계2"]}],"memories":["기억할 사실"],"events":[{"date":"YYYY-MM-DD","time":"HH:MM","title":"일정"}]}');
    return lines.join('\n');
  }

  function historyContents(limit) {
    var msgs = S.state.chat.filter(function (m) { return m.text && (m.role === 'user' || m.role === 'assistant'); });
    msgs = msgs.slice(-(limit || 12));
    return msgs.map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] };
    });
  }

  function fetchWithTimeout(url, options, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 30000);
    options = options || {};
    if (ctrl) options.signal = ctrl.signal;
    return fetch(url, options).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { res: res, body: body };
      });
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function errorMessage(res, body) {
    var msg = body && body.error && body.error.message ? body.error.message : '';
    if (res.status === 400 && /API key not valid/i.test(msg)) return 'API 키가 올바르지 않습니다. 키를 다시 확인해 주세요.';
    if (res.status === 403) return '이 키로는 호출이 허용되지 않았습니다. (403) ' + msg;
    if (res.status === 429) return '무료 사용 한도를 초과했습니다. 잠시 후 다시 시도하거나 로컬 규칙 모드로 전환하세요.';
    if (res.status === 404) return '선택한 모델을 사용할 수 없습니다. 설정에서 모델 목록을 새로고침해 주세요.';
    return 'Gemini 오류 (' + res.status + ')' + (msg ? ': ' + msg : '');
  }

  function extractText(body) {
    try {
      var cand = body.candidates && body.candidates[0];
      if (!cand) return '';
      var parts = (cand.content && cand.content.parts) || [];
      return parts.map(function (p) { return p.text || ''; }).join('').trim();
    } catch (e) { return ''; }
  }

  function parseJSON(text) {
    if (!text) return null;
    var s = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var start = s.indexOf('{'), end = s.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
  }

  function post(model, body) {
    var url = BASE + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(getKey());
    return fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, 30000).then(function (r) {
      if (!r.res.ok) {
        var err = new Error(errorMessage(r.res, r.body));
        err.status = r.res.status;
        throw err;
      }
      return r.body;
    });
  }

  function ask(opts) {
    opts = opts || {};
    var text = (opts.text || '').trim();
    if (!hasKey()) return Promise.reject(new Error('Gemini API 키가 설정되어 있지 않습니다.'));
    if (!text) return Promise.reject(new Error('보낼 내용이 없습니다.'));

    var contents = historyContents(12);
    // 현재 메시지는 히스토리에 이미 포함되어 있으므로 중복이면 하나 제거
    if (contents.length && contents[contents.length - 1].role === 'user' &&
        contents[contents.length - 1].parts[0].text === text) {
      // 그대로 사용
    } else {
      contents.push({ role: 'user', parts: [{ text: text }] });
    }

    return post(getModel(), {
      systemInstruction: { parts: [{ text: systemPrompt() }] },
      contents: contents,
      generationConfig: {
        temperature: 0.65,
        topP: 0.9,
        maxOutputTokens: 1400,
        responseMimeType: 'application/json'
      }
    }).then(function (body) {
      var raw = extractText(body);
      if (!raw) {
        var reason = body.promptFeedback && body.promptFeedback.blockReason;
        throw new Error(reason ? '요청이 안전 정책으로 차단되었습니다. (' + reason + ')' : '빈 응답을 받았습니다.');
      }
      var parsed = parseJSON(raw);
      var clean = cleanResult(parsed);
      var usage = body.usageMetadata || {};
      return {
        reply: clean.reply || raw.replace(/```[\s\S]*?```/g, '').trim(),
        tasks: clean.tasks,
        memories: clean.memories,
        events: clean.events,
        usage: usage,
        model: getModel()
      };
    });
  }

  function cleanResult(parsed) {
    var out = { reply: '', tasks: [], memories: [], events: [] };
    if (!parsed || typeof parsed !== 'object') return out;
    if (typeof parsed.reply === 'string') out.reply = parsed.reply.trim();
    if (Array.isArray(parsed.tasks)) {
      parsed.tasks.slice(0, 5).forEach(function (t) {
        if (!t || typeof t.title !== 'string' || !t.title.trim()) return;
        var mod = MODULE_KEYS.indexOf(t.module) !== -1 ? t.module : 'general';
        var steps = Array.isArray(t.steps)
          ? t.steps.filter(function (s) { return typeof s === 'string' && s.trim(); }).slice(0, 8)
          : [];
        out.tasks.push({
          title: t.title.trim().slice(0, 120),
          module: mod,
          priority: ['높음', '보통', '낮음'].indexOf(t.priority) !== -1 ? t.priority : '보통',
          steps: steps
        });
      });
    }
    if (Array.isArray(parsed.memories)) {
      parsed.memories.slice(0, 5).forEach(function (m) {
        if (typeof m === 'string' && m.trim().length >= 2) out.memories.push(m.trim().slice(0, 200));
      });
    }
    if (Array.isArray(parsed.events)) {
      parsed.events.slice(0, 5).forEach(function (e) {
        if (!e || typeof e.title !== 'string' || !e.title.trim()) return;
        var date = /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : S.todayStr();
        var time = /^\d{2}:\d{2}$/.test(e.time || '') ? e.time : '';
        out.events.push({ date: date, time: time, title: e.title.trim().slice(0, 120) });
      });
    }
    return out;
  }

  function test() {
    if (!hasKey()) return Promise.reject(new Error('먼저 API 키를 저장해 주세요.'));
    var started = Date.now();
    return post(getModel(), {
      contents: [{ role: 'user', parts: [{ text: '연결 확인: "연결되었습니다"라고만 답해 주세요.' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 40 }
    }).then(function (body) {
      return { ok: true, ms: Date.now() - started, text: extractText(body), model: getModel() };
    });
  }

  function listModels() {
    if (!hasKey()) return Promise.reject(new Error('먼저 API 키를 저장해 주세요.'));
    var url = BASE + '/models?key=' + encodeURIComponent(getKey()) + '&pageSize=100';
    return fetchWithTimeout(url, { method: 'GET' }, 20000).then(function (r) {
      if (!r.res.ok) throw new Error(errorMessage(r.res, r.body));
      var models = (r.body.models || []).filter(function (m) {
        return (m.supportedGenerationMethods || []).indexOf('generateContent') !== -1;
      }).map(function (m) {
        return { name: m.name.replace(/^models\//, ''), display: m.displayName || m.name, desc: m.description || '' };
      });
      return models;
    });
  }

  global.ChorokiGemini = {
    hasKey: hasKey,
    getModel: getModel,
    ask: ask,
    test: test,
    listModels: listModels,
    cleanResult: cleanResult
  };
})(window);
