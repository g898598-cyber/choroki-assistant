/* ============================================================
   초록이 CHOROKI — ai.js
   세 가지 AI 제공자를 한 인터페이스로 연결합니다.
     · Gemini (Google AI Studio 무료 키)
     · ChatGPT (OpenAI API 키)
     · Claude (Anthropic API 키)
   키는 이 브라우저의 localStorage에만 저장되며, 해당 제공자의 API 외에는
   어디로도 보내지 않습니다. 앱에는 어떤 키도 미리 넣어 두지 않았습니다.
   ============================================================ */
(function (global) {
  'use strict';

  var S = global.ChorokiStore;
  var D = global.ChorokiData;

  var MODULE_KEYS = D.MODULES.map(function (m) { return m.key; });

  var PROVIDERS = {
    gemini: {
      key: 'gemini',
      name: 'Gemini',
      title: 'Gemini (무료 추천)',
      keyField: 'geminiKey',
      modelField: 'geminiModel',
      defaultModel: 'gemini-3.5-flash-lite',
      models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'],
      keyHint: 'AIza… 로 시작하는 키',
      keyPattern: /^AIza[0-9A-Za-z_\-]{20,}$/,
      docs: 'https://aistudio.google.com/apikey',
      cost: '무료 등급 한도 내 0원',
      note: 'Google AI Studio에서 무료로 발급합니다. 무료 등급은 분당·일일 요청 한도가 있습니다.'
    },
    openai: {
      key: 'openai',
      name: 'ChatGPT',
      title: 'ChatGPT (OpenAI)',
      keyField: 'openaiKey',
      modelField: 'openaiModel',
      defaultModel: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
      keyHint: 'sk-… 로 시작하는 API 키',
      keyPattern: /^sk-[A-Za-z0-9_\-]{16,}$/,
      docs: 'https://platform.openai.com/api-keys',
      cost: 'API 사용료 별도 과금',
      note: 'ChatGPT Plus 구독과는 별도로 API 사용료가 부과됩니다. 키는 platform.openai.com에서 발급합니다.'
    },
    claude: {
      key: 'claude',
      name: 'Claude',
      title: 'Claude (Anthropic)',
      keyField: 'claudeKey',
      modelField: 'claudeModel',
      defaultModel: 'claude-sonnet-4-5',
      models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-3-7-sonnet-latest'],
      keyHint: 'sk-ant-… 로 시작하는 API 키',
      keyPattern: /^sk-ant-[A-Za-z0-9_\-]{16,}$/,
      docs: 'https://console.anthropic.com/settings/keys',
      cost: 'API 사용료 별도 과금',
      note: '브라우저에서 직접 호출하므로 anthropic-dangerous-direct-browser-access 헤더를 사용합니다. 키가 브라우저에 남는 점을 감안해 본인 기기에서만 쓰세요.'
    }
  };

  var ORDER = ['gemini', 'openai', 'claude'];

  function provider() {
    var p = S.state.settings.aiProvider || 'gemini';
    return PROVIDERS[p] ? p : 'gemini';
  }
  function providerDef(p) { return PROVIDERS[p || provider()]; }

  function keyOf(p) {
    var def = providerDef(p);
    return String((S.state.settings[def.keyField] || '')).trim();
  }
  function modelOf(p) {
    var def = providerDef(p);
    var saved = S.state.settings[def.modelField];
    if (def.key === 'gemini' && /^gemini-(?:2\.0-flash(?:-lite)?(?:-001)?|2\.5-flash|2\.5-flash-preview-09-2025)$/.test(saved || '')) return def.defaultModel;
    return saved || def.defaultModel;
  }
  function hasKey(p) { return !!keyOf(p); }
  function available() {
    return ORDER.filter(function (p) { return hasKey(p); });
  }
  function label(p) {
    var k = p || provider();
    var def = providerDef(k);
    return def.name + ' · ' + modelOf(k);
  }

  /* ---------------- 공통 프롬프트 ---------------- */
  function systemPrompt() {
    var today = new Date();
    var w = ['일', '월', '화', '수', '목', '금', '토'][today.getDay()];
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    var dateLine = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
    var lines = [
      '너는 "초록이"라는 이름의 개인 AI 비서다. 사용자의 일정·업무·기억을 돕는다.',
      '오늘은 ' + dateLine + ' ' + w + '요일 (Asia/Seoul)이다.',
      '규칙:',
      '- 항상 한국어로, 짧고 분명하게 답한다. 이모지는 쓰지 않는다.',
      '- 외부 서비스의 실행 결과를 확인하지 않은 경우 완료라고 말하지 않는다. 결제·예약 등 승인 필요한 행동은 실행 여부를 명확히 구분한다.',
      '- 사용자가 대본·문서·기획·코드 등 결과물을 요청하면 reply에 완성된 결과물을 바로 작성한다. 업무 등록을 명시적으로 요청했을 때만 tasks를 생성한다.',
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
    lines.push('외부 서비스가 실제로 실행되었는지 확인할 수 없다. 등록·발송·결제·게시·삭제 또는 이미지 생성이 완료됐다고 말하지 말고, 할 수 있다면 초안을 제공한다.');
    lines.push('출력은 아래 JSON 하나만. 다른 텍스트나 설명, 코드블록 표시 금지.');
    lines.push('{"reply":"사용자에게 보여줄 답변","tasks":[{"title":"업무 제목","module":"general","priority":"보통","steps":["단계1","단계2"]}],"memories":["기억할 사실"],"events":[{"date":"YYYY-MM-DD","time":"HH:MM","title":"일정"}]}');
    return lines.join('\n');
  }

  function history(limit) {
    var msgs = S.state.chat.filter(function (m) { return m.text && (m.role === 'user' || m.role === 'assistant'); });
    return msgs.slice(-(limit || 12));
  }

  /* ---------------- 공통 도구 ---------------- */
  function fetchWithTimeout(url, options, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 45000);
    options = options || {};
    if (ctrl) options.signal = ctrl.signal;
    return fetch(url, options).then(function (res) {
      return res.text().then(function (txt) {
        var body = {};
        try { body = txt ? JSON.parse(txt) : {}; } catch (e) { body = { raw: txt }; }
        return { res: res, body: body };
      }).finally(function(){ clearTimeout(timer); });
    }, function (err) {
      clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('응답이 너무 늦습니다. 네트워크나 제공자 상태를 확인해 주세요.');
      throw new Error('네트워크 오류로 연결하지 못했습니다. 주소·차단(CORS)·인터넷 상태를 확인해 주세요. (' + (err && err.message ? err.message : '연결 실패') + ')');
    });
  }

  function parseJSON(text) {
    if (!text) return null;
    var s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var start = s.indexOf('{'), end = s.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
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

  function looksLikeJSON(text) {
    var s = String(text || '').trim();
    return s.indexOf('{') !== -1 && s.indexOf('}') !== -1;
  }

  /* ---------------- Gemini ---------------- */
  var GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

  function geminiError(res, body) {
    var msg = body && body.error && body.error.message ? body.error.message : '';
    if (res.status === 400 && /API key not valid/i.test(msg)) return 'Gemini API 키가 올바르지 않습니다. 키를 다시 확인해 주세요.';
    if (res.status === 400) return 'Gemini 요청이 올바르지 않습니다. (400) ' + msg;
    if (res.status === 403) return '이 키로는 호출이 허용되지 않았습니다. (403) ' + msg;
    if (res.status === 429) return 'Gemini 무료 사용 한도를 초과했습니다. 잠시 후 다시 시도하거나 다른 AI로 바꿔 주세요.';
    if (res.status === 404) return '선택한 Gemini 모델을 사용할 수 없습니다. 설정에서 모델을 확인해 주세요.';
    return 'Gemini 오류 (' + res.status + ')' + (msg ? ': ' + msg : '');
  }

  function geminiPost(model, body, ms) {
    var url = GEMINI_BASE + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(keyOf('gemini'));
    return fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, ms || 45000).then(function (r) {
      if (!r.res.ok) throw new Error(geminiError(r.res, r.body));
      return r.body;
    });
  }

  function geminiAsk(text) {
    var contents = history(12).map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] };
    });
    var last = contents[contents.length - 1];
    if (!last || last.role !== 'user' || last.parts[0].text !== text) {
      contents.push({ role: 'user', parts: [{ text: text }] });
    }
    return geminiPost(modelOf('gemini'), {
      systemInstruction: { parts: [{ text: systemPrompt() }] },
      contents: contents,
      generationConfig: {
        temperature: 0.65,
        topP: 0.9,
        maxOutputTokens: 8192,
        responseMimeType: 'application/json'
      }
    }).then(function (body) {
      var cand = body.candidates && body.candidates[0];
      var parts = (cand && cand.content && cand.content.parts) || [];
      var raw = parts.map(function (p) { return p.text || ''; }).join('').trim();
      if (!raw) {
        var reason = body.promptFeedback && body.promptFeedback.blockReason;
        throw new Error(reason ? '요청이 안전 정책으로 차단되었습니다. (' + reason + ')' : 'Gemini가 빈 응답을 보냈습니다.');
      }
      return finish(raw, body.usageMetadata || {});
    });
  }

  /* ---------------- OpenAI ---------------- */
  function openaiError(res, body) {
    var msg = body && body.error && body.error.message ? body.error.message : (body && body.raw ? body.raw.slice(0, 160) : '');
    if (res.status === 401) return 'OpenAI API 키가 올바르지 않거나 만료되었습니다. (401)';
    if (res.status === 429) return 'OpenAI 사용 한도 또는 결제 한도에 걸렸습니다. (429) ' + msg;
    if (res.status === 404) return '선택한 OpenAI 모델을 사용할 수 없습니다. (404) ' + msg;
    if (res.status === 400 && /model/i.test(msg)) return '모델 이름을 확인해 주세요. (400) ' + msg;
    return 'OpenAI 오류 (' + res.status + ')' + (msg ? ': ' + msg : '');
  }

  function openaiAsk(text) {
    var messages = [{ role: 'system', content: systemPrompt() }];
    history(12).forEach(function (m) {
      messages.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text });
    });
    if (messages[messages.length - 1].content !== text || messages[messages.length - 1].role !== 'user') {
      messages.push({ role: 'user', content: text });
    }
    return fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + keyOf('openai')
      },
      body: JSON.stringify({
        model: modelOf('openai'),
        messages: messages,
        temperature: 0.6,
        max_tokens: 4096,
        response_format: { type: 'json_object' }
      })
    }, 45000).then(function (r) {
      if (!r.res.ok) throw new Error(openaiError(r.res, r.body));
      var ch = r.body.choices && r.body.choices[0];
      var raw = (ch && ch.message && ch.message.content) || '';
      if (!raw.trim()) throw new Error('OpenAI가 빈 응답을 보냈습니다.');
      return finish(raw, r.body.usage || {});
    });
  }

  /* ---------------- Claude ---------------- */
  function claudeError(res, body) {
    var msg = body && body.error && body.error.message ? body.error.message : (body && body.raw ? body.raw.slice(0, 160) : '');
    if (res.status === 401) return 'Anthropic API 키가 올바르지 않습니다. (401)';
    if (res.status === 403) return '이 키로는 호출 권한이 없습니다. (403) ' + msg;
    if (res.status === 429) return 'Anthropic 사용 한도에 걸렸습니다. (429) ' + msg;
    if (res.status === 404) return '선택한 Claude 모델을 사용할 수 없습니다. (404) ' + msg;
    return 'Claude 오류 (' + res.status + ')' + (msg ? ': ' + msg : '');
  }

  function claudeAsk(text) {
    var messages = [];
    history(12).forEach(function (m) {
      var role = m.role === 'user' ? 'user' : 'assistant';
      if (!messages.length && role !== 'user') return;
      if (messages.length && messages[messages.length - 1].role === role) {
        messages[messages.length - 1].content += '\n' + m.text;
      } else {
        messages.push({ role: role, content: m.text });
      }
    });
    if (!messages.length || messages[messages.length - 1].role !== 'user' || messages[messages.length - 1].content !== text) {
      messages.push({ role: 'user', content: text });
    }
    return fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': keyOf('claude'),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: modelOf('claude'),
        max_tokens: 4096,
        temperature: 0.6,
        system: systemPrompt(),
        messages: messages
      })
    }, 45000).then(function (r) {
      if (!r.res.ok) throw new Error(claudeError(r.res, r.body));
      var parts = Array.isArray(r.body.content) ? r.body.content : [];
      var raw = parts.map(function (p) { return p.type === 'text' ? p.text || '' : ''; }).join('').trim();
      if (!raw) throw new Error('Claude가 빈 응답을 보냈습니다.');
      return finish(raw, r.body.usage || {});
    });
  }

  /* ---------------- 긴 글 생성 (앞단 기획·대본) ---------------- */
  /* 대화용 ask()는 JSON 한 덩어리(1,400토큰)로 답하므로 10채널 기획처럼
     긴 결과는 잘립니다. generate()는 JSON 없이 긴 글을 그대로 받습니다. */
  function rawSystem(extra) {
    return [
      '너는 "초록이"라는 이름의 개인 AI 비서다. 사용자가 준 작업 지침을 그대로 따라 완성된 결과만 쓴다.',
      '지침에 적힌 형식(표·번호·소제목·자막·대본)을 그대로 지키고, 지침에 없는 인사말·서론·맺음말을 덧붙이지 않는다.',
      '실제로 하지 않은 일을 했다고 쓰지 않는다. 메일 발송·결제·예약·업로드는 이 앱이 실행하지 않는다.',
      '지침에 이모지 요구가 없으면 이모지를 쓰지 않는다. 같은 말을 반복하지 않는다.',
      extra || ''
    ].join('\n');
  }

  function geminiGenerate(text, maxTokens) {
    var body = {
      systemInstruction: { parts: [{ text: rawSystem() }] },
      contents: [{ role: 'user', parts: [{ text: text }] }],
      generationConfig: { temperature: 0.7, topP: 0.95, maxOutputTokens: maxTokens }
    };
    /* 2.5 계열은 생각(thinking)에 토큰을 먼저 쓰면 긴 글이 잘릴 수 있어
       생각을 끄고 보냅니다. 모델이 지원하지 않으면(400) 그냥 다시 보냅니다. */
    var useThinkingOff = /^gemini-2\.5/.test(modelOf('gemini'));
    if (useThinkingOff) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
    var call = function () {
      return geminiPost(modelOf('gemini'), body, 120000).then(function (res) {
        var cand = res.candidates && res.candidates[0];
        var parts = (cand && cand.content && cand.content.parts) || [];
        var raw = parts.map(function (p) { return p.text || ''; }).join('').trim();
        if (!raw) {
          var reason = res.promptFeedback && res.promptFeedback.blockReason;
          throw new Error(reason ? '요청이 안전 정책으로 차단되었습니다. (' + reason + ')' : 'Gemini가 빈 응답을 보냈습니다.');
        }
        if (cand.finishReason === 'MAX_TOKENS') raw += '\n\n(응답이 길어 끝이 잘렸습니다. 지침을 나누어 다시 실행해 주세요.)';
        return raw;
      });
    };
    return call().catch(function (e) {
      if (useThinkingOff && /400/.test(e.message || '')) {
        delete body.generationConfig.thinkingConfig;
        return call();
      }
      throw e;
    });
  }

  function openaiGenerate(text, maxTokens) {
    return fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + keyOf('openai') },
      body: JSON.stringify({
        model: modelOf('openai'),
        messages: [{ role: 'system', content: rawSystem() }, { role: 'user', content: text }],
        temperature: 0.7,
        max_tokens: maxTokens
      })
    }, 120000).then(function (r) {
      if (!r.res.ok) throw new Error(openaiError(r.res, r.body));
      var ch = r.body.choices && r.body.choices[0];
      var raw = (ch && ch.message && ch.message.content || '').trim();
      if (!raw) throw new Error('OpenAI가 빈 응답을 보냈습니다.');
      if (ch.finish_reason === 'length') raw += '\n\n(응답이 길어 끝이 잘렸습니다. 지침을 나누어 다시 실행해 주세요.)';
      return raw;
    });
  }

  function claudeGenerate(text, maxTokens) {
    return fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': keyOf('claude'),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: modelOf('claude'),
        max_tokens: maxTokens,
        temperature: 0.7,
        system: rawSystem(),
        messages: [{ role: 'user', content: text }]
      })
    }, 120000).then(function (r) {
      if (!r.res.ok) throw new Error(claudeError(r.res, r.body));
      var parts = Array.isArray(r.body.content) ? r.body.content : [];
      var raw = parts.map(function (p) { return p.type === 'text' ? p.text || '' : ''; }).join('').trim();
      if (!raw) throw new Error('Claude가 빈 응답을 보냈습니다.');
      if (r.body.stop_reason === 'max_tokens') raw += '\n\n(응답이 길어 끝이 잘렸습니다. 지침을 나누어 다시 실행해 주세요.)';
      return raw;
    });
  }

  function generate(opts) {
    opts = opts || {};
    var text = String(opts.text || '').trim();
    if (!text) return Promise.reject(new Error('보낼 지침이 없습니다.'));
    if (!hasKey()) return Promise.reject(new Error(providerDef().name + ' API 키가 설정되어 있지 않습니다.'));
    var max = Math.min(Math.max(Number(opts.maxTokens) || 6000, 800), 8000);
    var p = provider();
    if (p === 'openai') return openaiGenerate(text, max);
    if (p === 'claude') return claudeGenerate(text, max);
    return geminiGenerate(text, max);
  }

  /* ---------------- 결과 정리 ---------------- */
  function finish(raw, usage) {
    var parsed = parseJSON(raw);
    if (!parsed) {
      return {
        reply: String(raw).replace(/```[\s\S]*?```/g, '').trim(),
        tasks: [], memories: [], events: [], usage: usage,
        model: modelOf(), provider: provider(), structured: false
      };
    }
    var clean = cleanResult(parsed);
    return {
      reply: clean.reply || raw.trim(),
      tasks: clean.tasks,
      memories: clean.memories,
      events: clean.events,
      usage: usage,
      model: modelOf(),
      provider: provider(),
      structured: true
    };
  }

  /* ---------------- 공개 API ---------------- */
  function ask(opts) {
    opts = opts || {};
    var text = (opts.text || '').trim();
    if (!hasKey()) {
      return Promise.reject(new Error(providerDef().name + ' API 키가 설정되어 있지 않습니다. 설정에서 키를 넣어 주세요.'));
    }
    if (!text) return Promise.reject(new Error('보낼 내용이 없습니다.'));
    var p = provider();
    if (p === 'openai') return openaiAsk(text);
    if (p === 'claude') return claudeAsk(text);
    return geminiAsk(text);
  }

  function test(p) {
    p = p || provider();
    if (!hasKey(p)) return Promise.reject(new Error('먼저 ' + providerDef(p).name + ' API 키를 저장해 주세요.'));
    var started = Date.now();
    var prev = provider();
    // 테스트는 현재 선택된 제공자 설정을 그대로 사용합니다.
    if (p !== prev) {
      return Promise.reject(new Error('다른 제공자를 테스트하려면 먼저 그 제공자를 선택해 주세요.'));
    }
    if (p === 'gemini') {
      return geminiPost(modelOf('gemini'), {
        contents: [{ role: 'user', parts: [{ text: '연결 확인: "연결되었습니다"라고만 답해 주세요.' }] }],
        generationConfig: { temperature: 0, maxOutputTokens: 40 }
      }).then(function (body) {
        var cand = body.candidates && body.candidates[0];
        var parts = (cand && cand.content && cand.content.parts) || [];
        var text = parts.map(function (x) { return x.text || ''; }).join('').trim();
        return { ok: true, ms: Date.now() - started, text: text, model: modelOf(p), provider: p, providerName: providerDef(p).name };
      });
    }
    if (p === 'openai') {
      return fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + keyOf(p) },
        body: JSON.stringify({
          model: modelOf(p),
          messages: [{ role: 'user', content: '연결 확인: "연결되었습니다"라고만 답해 주세요.' }],
          max_tokens: 30,
          temperature: 0
        })
      }, 30000).then(function (r) {
        if (!r.res.ok) throw new Error(openaiError(r.res, r.body));
        var ch = r.body.choices && r.body.choices[0];
        return { ok: true, ms: Date.now() - started, text: (ch && ch.message && ch.message.content || '').trim(), model: modelOf(p), provider: p, providerName: providerDef(p).name };
      });
    }
    return fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': keyOf(p),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: modelOf(p),
        max_tokens: 40,
        temperature: 0,
        messages: [{ role: 'user', content: '연결 확인: "연결되었습니다"라고만 답해 주세요.' }]
      })
    }, 30000).then(function (r) {
      if (!r.res.ok) throw new Error(claudeError(r.res, r.body));
      var parts = Array.isArray(r.body.content) ? r.body.content : [];
      var text = parts.map(function (x) { return x.type === 'text' ? x.text || '' : ''; }).join('').trim();
      return { ok: true, ms: Date.now() - started, text: text, model: modelOf(p), provider: p, providerName: providerDef(p).name };
    });
  }

  function listModels() {
    if (provider() !== 'gemini') {
      return Promise.reject(new Error('모델 목록 자동 조회는 Gemini에서만 지원합니다. 다른 제공자는 모델 이름을 직접 입력해 주세요.'));
    }
    if (!hasKey('gemini')) return Promise.reject(new Error('먼저 Gemini API 키를 저장해 주세요.'));
    var url = GEMINI_BASE + '/models?key=' + encodeURIComponent(keyOf('gemini')) + '&pageSize=100';
    return fetchWithTimeout(url, { method: 'GET' }, 20000).then(function (r) {
      if (!r.res.ok) throw new Error(geminiError(r.res, r.body));
      return (r.body.models || []).filter(function (m) {
        return (m.supportedGenerationMethods || []).indexOf('generateContent') !== -1;
      }).map(function (m) {
        return { name: m.name.replace(/^models\//, ''), display: m.displayName || m.name, desc: m.description || '' };
      });
    });
  }

  global.ChorokiAI = {
    PROVIDERS: PROVIDERS,
    ORDER: ORDER,
    provider: provider,
    providerDef: providerDef,
    keyOf: keyOf,
    modelOf: modelOf,
    hasKey: hasKey,
    available: available,
    label: label,
    getModel: function () { return modelOf(); },
    systemPrompt: systemPrompt,
    ask: ask,
    generate: generate,
    test: test,
    listModels: listModels,
    cleanResult: cleanResult,
    parseJSON: parseJSON
  };
})(window);
