/* ============================================================
   초록이 CHOROKI — nlu.js
   AI 키가 없을 때도 실제로 동작하는 한국어 명령 파서.
   지원: 일정 추가/조회/완료, 업무 등록/조회, 기억 저장, 지침 추가.
   ============================================================ */
(function (global) {
  'use strict';

  var S = global.ChorokiStore;
  var D = global.ChorokiData;

  var WEEKDAYS = { '일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6 };

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function extractDateTime(raw, base) {
    var s = ' ' + raw + ' ';
    var now = base ? new Date(base) : new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var dateFound = false, timeFound = false, hasMeridiem = false;

    // 상대 날짜
    var rel = s.match(/(오늘|내일|모레|글피)/);
    if (rel) {
      var add = { '오늘': 0, '내일': 1, '모레': 2, '글피': 3 }[rel[1]];
      d.setDate(d.getDate() + add);
      dateFound = true;
      s = s.replace(rel[0], ' ');
    }

    // N월 N일
    var md = s.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (md) {
      var m = parseInt(md[1], 10) - 1, day = parseInt(md[2], 10);
      var cand = new Date(d.getFullYear(), m, day);
      if (cand.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - 30 * 86400000) {
        cand.setFullYear(cand.getFullYear() + 1);
      }
      d = cand;
      dateFound = true;
      s = s.replace(md[0], ' ');
    } else {
      // 12/5 형식
      var sl = s.match(/(\d{1,2})\s*[\/.]\s*(\d{1,2})(?!\d)/);
      if (sl) {
        var m2 = parseInt(sl[1], 10) - 1, d2 = parseInt(sl[2], 10);
        if (m2 >= 0 && m2 < 12 && d2 >= 1 && d2 <= 31) {
          var cand2 = new Date(d.getFullYear(), m2, d2);
          if (cand2.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - 30 * 86400000) {
            cand2.setFullYear(cand2.getFullYear() + 1);
          }
          d = cand2; dateFound = true;
          s = s.replace(sl[0], ' ');
        }
      }
    }

    // 요일 (다음 해당 요일)
    if (!dateFound) {
      var wd = s.match(/(월|화|수|목|금|토|일)요일/);
      if (wd) {
        var target = WEEKDAYS[wd[1]];
        var diff = (target - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setDate(d.getDate() + diff);
        dateFound = true;
        s = s.replace(wd[0], ' ');
      }
    }

    // 오전/오후
    if (/(오후|저녁|밤|낮)/.test(s)) hasMeridiem = true;
    var isPM = /(오후|저녁|밤|낮)/.test(s);
    var isAM = /(오전|아침|새벽)/.test(s);

    // HH:MM
    var colon = s.match(/(\d{1,2}):(\d{2})/);
    if (colon) {
      var hh = parseInt(colon[1], 10), mm = parseInt(colon[2], 10);
      if (hh < 24 && mm < 60) {
        if (isPM && hh < 12) hh += 12;
        if (isAM && hh === 12) hh = 0;
        timeFound = true;
        d.setHours(hh, mm, 0, 0);
        s = s.replace(colon[0], ' ');
      }
    }

    // N시 (N분/반)
    if (!timeFound) {
      var kor = s.match(/(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?/);
      if (kor) {
        var h = parseInt(kor[1], 10);
        var mi = kor[2] ? parseInt(kor[2], 10) : (kor[3] ? 30 : 0);
        if (isPM && h < 12) h += 12;
        if (isAM && h === 12) h = 0;
        if (h >= 0 && h < 24 && mi >= 0 && mi < 60) {
          timeFound = true;
          d.setHours(h, mi, 0, 0);
          s = s.replace(kor[0], ' ');
        }
      }
    }

    // 아침/저녁만 있고 시각이 없으면 기본 시각
    if (!timeFound) {
      if (/아침/.test(s)) { d.setHours(8, 0, 0, 0); timeFound = true; }
      else if (/점심/.test(s)) { d.setHours(12, 0, 0, 0); timeFound = true; }
      else if (/(저녁|오후)/.test(s)) { d.setHours(18, 0, 0, 0); timeFound = true; }
      else if (/밤/.test(s)) { d.setHours(20, 0, 0, 0); timeFound = true; }
    }

    s = s.replace(/(오전|오후|아침|점심|저녁|밤|새벽|낮)/g, ' ');

    return {
      date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
      time: timeFound ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : '',
      rest: s,
      dateFound: dateFound,
      timeFound: timeFound
    };
  }

  function cleanTitle(text) {
    return String(text || '')
      .replace(/[,:;·•]+/g, ' ')
      .replace(/^\s*(좀|제발|그리고|나|저)\s+/g, '')
      .replace(/\s+(을|를|의|에|으로|로|은|는|이|가|도|만|좀)\s*$/g, '')
      .replace(/\s*(해줘|해주세요|해줘요|해놔|하자|부탁해|줘|주세요)\s*$/g, '')
      .replace(/\s+(업무|할 ?일|작업)\s*$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function dayLabel(dateStr) {
    var t = S.todayStr();
    if (dateStr === t) return '오늘';
    var d = new Date(dateStr + 'T00:00:00');
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var diff = Math.round((d - today) / 86400000);
    if (diff === 1) return '내일';
    if (diff === 2) return '모레';
    var w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + w + ')';
  }

  function cap(s) {
    s = String(s || '').trim();
    if (!s) return s;
    if (s.length > 60) s = s.slice(0, 60) + '…';
    return s;
  }

  function listEvents() {
    var t = S.todayStr();
    var evs = S.eventsOn(t);
    if (!evs.length) {
      return '오늘 등록된 일정이 없습니다.\n“내일 오후 3시 회의 일정 추가”처럼 말하면 바로 등록됩니다.';
    }
    var lines = evs.map(function (e, i) {
      return (i + 1) + '. ' + (e.time ? e.time + ' ' : '') + e.title + (e.done ? ' (완료)' : '');
    });
    return '오늘 일정 ' + evs.length + '건입니다.\n' + lines.join('\n');
  }

  function taskSummary() {
    var s = S.taskStats();
    if (!s.total) {
      return '등록된 업무가 없습니다.\n“업무 등록: 유튜브 쇼츠 대본 작성”처럼 말해 보세요.';
    }
    var lines = [];
    if (s.running) lines.push('진행 중 ' + s.running + '건');
    if (s.awaiting) lines.push('승인 대기 ' + s.awaiting + '건');
    if (s.error) lines.push('오류 ' + s.error + '건');
    lines.push('완료 ' + s.done + '건');
    var recent = S.state.tasks.filter(function (t) { return t.status !== 'done'; }).slice(0, 3)
      .map(function (t) { return '· ' + cap(t.title) + ' — ' + D.STATUS_MAP[t.status].label + ' ' + t.progress + '%'; });
    return '업무 현황: ' + lines.join(' / ') + '.' + (recent.length ? '\n' + recent.join('\n') : '');
  }

  function helpText() {
    return [
      '제가 지금 이 기기에서 바로 할 수 있는 일입니다.',
      '· 일정 — “내일 오후 3시 학부모 상담 일정 추가”',
      '· 업무 등록 — “업무 등록: 쇼츠 대본 작성”',
      '· 기억 저장 — “기억해: 세쌍둥이는 6학년”',
      '· 지침 추가 — “지침 추가: 답은 세 줄 이내로”',
      '· 조회 — “오늘 일정 보여줘”, “업무 현황”',
      '· 완료 — “1번 완료”',
      '· 쇼츠 스튜디오 — “쇼츠 스튜디오 열어줘”',
      '· 성향 진단 — “내 AI 성향 진단해줘”',
      '',
      '자유로운 대화와 자동 계획은 설정에서 Gemini·ChatGPT·Claude 중 하나의 키를 넣으면 켜집니다.'
    ].join('\n');
  }

  function handleLocal(raw) {
    var text = String(raw || '').trim();
    var t = text.toLowerCase();
    var out = { reply: '', chips: [], mode: 'local', registered: 0 };
    if (!text) { out.reply = '무엇을 도와드릴까요?'; return out; }

    /* 인사 */
    if (/^(안녕|하이|헬로|반가|초록이)/.test(text) && text.length < 16) {
      out.reply = '안녕하세요, 초록이입니다. 일정·업무·기억을 맡겨 주세요.';
      out.chips = ['오늘 일정 보여줘', '업무 현황', '도움말'];
      return out;
    }

    /* 도움말 */
    if (/도움말|사용법|뭘 할 수|무엇을 할 수|기능/.test(text)) {
      out.reply = helpText();
      out.chips = ['오늘 일정 보여줘', '업무 등록: 쇼츠 대본 작성', '기억해: 나는 아침형'];
      return out;
    }

    /* 지침 추가 */
    if (/지침/.test(text) && /(추가|등록|저장|기억)/.test(text)) {
      var ins = text.replace(/^.*?지침\s*(을|를)?\s*(추가|등록|저장)?\s*[:：]?\s*/, '');
      ins = cleanTitle(ins);
      if (ins) {
        var proj = '기본';
        var pm = text.match(/([가-힣A-Za-z0-9 ]{2,20})\s*프로젝트\s*지침/);
        if (pm) proj = pm[1].trim();
        S.addInstruction(proj, ins);
        out.reply = '지침을 저장했습니다.\n“' + proj + '” · ' + ins;
        out.action = { goto: 'settings' };
        return out;
      }
    }

    /* 기억 저장 */
    if (/기억/.test(text) && /(저장|기억해|기억해줘|추가|외워|잊지)/.test(text)) {
      var mem = text.replace(/^.*?기억\s*(해|해줘|해놔|저장|추가|해두|해둬)?\s*[:：]?\s*/, '');
      mem = mem.replace(/^[\s,:=]+/, '');
      mem = cleanTitle(mem);
      if (mem && mem.length >= 2) {
        S.addMemory(mem, '대화');
        out.reply = '기억해 두었습니다. 이 브라우저에만 저장됩니다.\n· ' + mem;
        return out;
      }
      out.reply = '기억할 내용을 함께 말해 주세요. 예) “기억해: 세쌍둥이는 6학년”';
      return out;
    }

    /* 쇼츠 스튜디오 */
    if (/(쇼츠|숏츠)\s*(스튜디오|만들|제작|렌더)/.test(text) || /(영상|쇼츠)\s*(만들|렌더|인코딩)/.test(text)) {
      out.reply = '쇼츠 스튜디오를 열었습니다.\n· 이미지를 올리거나 “샘플 이미지 3장”을 누르세요.\n· 렌더링을 누르면 실제 .mp4 파일이 만들어집니다.';
      out.action = { goto: 'shorts' };
      out.chips = ['쇼츠 스튜디오 열어줘', '업무 현황'];
      return out;
    }

    /* 성향 진단 */
    if (/(성향|진단|mbti|검사|코치)/i.test(text)) {
      out.reply = '내 AI 성향 진단을 열었습니다.\n8문항 · 약 1분이면 점수와 유형, 성장 미션을 볼 수 있습니다.';
      out.action = { goto: 'profile' };
      out.chips = ['내 AI 성향 진단해줘', '오늘 일정 보여줘'];
      return out;
    }

    /* 업무 조회 */
    if (/(업무|할 ?일|작업)/.test(text) && /(현황|목록|보여|알려|뭐|뭐가|있어|남았)/.test(text)) {
      out.reply = taskSummary();
      out.action = { goto: 'tasks' };
      out.chips = ['업무 등록: 쇼츠 대본 작성', '오늘 일정 보여줘'];
      return out;
    }

    /* 일정 조회 */
    if (/(일정|스케줄)/.test(text) && /(보여|알려|뭐|뭐가|있어|목록|조회)/.test(text)) {
      out.reply = listEvents();
      out.action = { goto: 'home' };
      out.chips = ['내일 오전 10시 회의 일정 추가'];
      return out;
    }

    /* 완료 처리 (1번 완료) */
    var doneM = text.match(/^(\d+)\s*번\s*(완료|끝냈|다 했)/);
    if (doneM) {
      var idx = parseInt(doneM[1], 10) - 1;
      var list = S.eventsOn(S.todayStr());
      if (list[idx]) {
        S.toggleEvent(list[idx].id);
        out.reply = '“' + list[idx].title + '”을(를) 완료로 표시했습니다.';
      } else {
        out.reply = '그 번호의 일정이 없습니다. “오늘 일정 보여줘”로 확인해 주세요.';
      }
      return out;
    }

    /* 업무 등록 */
    var isTask = /(업무|할 ?일|작업|태스크)\s*(로|으로)?\s*(등록|추가|만들|생성|넣|해줘)/.test(text) ||
                 /(업무|할 ?일|작업)\s*[:：]/.test(text);
    if (isTask) {
      var tt = text
        .replace(/(을|를)?\s*(업무|할 ?일|작업|태스크)\s*(로|으로)\s*(등록|추가|만들|생성|넣|해줘|해)?\s*(해줘|해|줘|주세요)?/g, ' ')
        .replace(/^\s*(업무|할 ?일|작업|태스크)\s*(등록|추가|만들|생성|넣|해줘|해)?\s*[:：]?\s*/g, ' ')
        .replace(/(등록|추가|만들|생성)\s*(해줘|해|주세요|줘)?\s*$/g, ' ');
      tt = cleanTitle(tt);
      if (tt.length >= 2) {
        var task = S.addTask({ title: tt, source: '대화' });
        out.reply = '업무로 등록했습니다.\n· ' + tt + '\n· 모듈: ' + D.MODULE_MAP[task.module].name +
          (S.state.settings.autoRun ? ' · 계획을 자동으로 세웠습니다.' : '\n업무 탭에서 “계획 수립”을 누르면 단계가 만들어집니다.');
        out.action = { goto: 'tasks' };
        out.chips = ['업무 현황'];
        return out;
      }
      out.reply = '업무 내용을 함께 말해 주세요. 예) “업무 등록: 쇼츠 대본 작성”';
      return out;
    }

    /* 일정 등록 (추가/등록/잡아) */
    var isEvent = /(일정|스케줄|약속)/.test(text) &&
      /(추가|등록|잡아|잡자|넣어|만들|넣|해줘)/.test(text);
    if (isEvent) {
      var dt = extractDateTime(text);
      var title = dt.rest
        .replace(/(일정|스케줄|약속)\s*(을|를|으로|에|은|는|이|가)?/g, ' ')
        .replace(/(추가|등록|잡아|잡자|넣어|만들어|넣|해줘|해|해주세요|해놔)/g, ' ');
      title = cleanTitle(title);
      if (!title) title = '일정';
      var dup = S.conflictsOn(dt.date, dt.time);
      var ev = S.addEvent({ date: dt.date, time: dt.time, title: title });
      out.reply = '일정을 등록했습니다.\n· ' + dayLabel(ev.date) + (ev.time ? ' ' + ev.time : '') + ' · ' + ev.title +
        (dup.length ? '\n※ 같은 시간에 이미 “' + dup[0].title + '” 일정이 있습니다.' : '');
      out.action = { goto: 'home' };
      out.chips = ['오늘 일정 보여줘'];
      return out;
    }

    /* 업무처럼 보이는 "~해줘" 요청 → 확인 칩 제공 */
    if (/(해줘|해주세요|준비해|만들어|정리해|알아봐|찾아봐)/.test(text) && text.length >= 6) {
      var cand = cleanTitle(text.replace(/(해줘|해주세요|준비해|만들어|정리해|알아봐|찾아봐)/g, ''));
      out.reply = 'AI 키가 없어서 자유 문장은 바로 이해하지 못했습니다.\n업무로 등록해 두면 계획을 세워 진행할 수 있습니다.';
      out.chips = ['업무 등록: ' + cap(cand)];
      out.pending = cand;
      return out;
    }

    out.reply = '이해하지 못했습니다. 제가 바로 할 수 있는 일은 일정·업무·기억·지침입니다.\n“도움말”이라고 하면 예시를 보여 드립니다.';
    out.chips = ['도움말', '오늘 일정 보여줘'];
    return out;
  }

  global.ChorokiNLU = {
    handleLocal: handleLocal,
    extractDateTime: extractDateTime,
    helpText: helpText
  };
})(window);
