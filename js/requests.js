/* Narrow, deterministic requests. Never replace a Google/recurring request with a local event. */
(function (global) {
  'use strict';
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const dayCodes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const hours = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두'];
  const sin = '영일이삼사오육칠팔구';
  const dateKey = d => d.toISOString().slice(0, 10);
  function normalizeClock(text) {
    return text.replace(/(열\s*[한두]|다섯|여섯|일곱|여덟|아홉|열|한|두|세|네)\s*시(?!간)/g, (_, h) => hours.indexOf(h.replace(/\s/g, '')) + '시')
      .replace(/([일이삼사오]?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구])\s*분/g, (_, m) => {
        const a = m.split('십');
        return (a.length === 1 ? sin.indexOf(a[0]) : 10 * (a[0] ? sin.indexOf(a[0]) : 1) + (a[1] ? sin.indexOf(a[1]) : 0)) + '분';
      });
  }
  function readCalendar(raw) {
    const s = String(raw || '').trim();
    const text = normalizeClock(s).replace(/((?:\d{1,2}\s*시(?:\s*(?:\d{1,2}\s*분|반))?|\d{1,2}:\d{2}))\s*에(?=\s|[가-힣])/g,'$1 ');
    const google = /(구글|google)\s*(?:캘린더|달력|일정)/i.test(s);
    const explicit = google || /일정|스케줄|달력|약속/.test(s);
    const action = /추가|등록|잡아|넣어|적어|저장|기록/.test(s);
    if (google && /지우|삭제|변경|수정|초대|공유/.test(s)) return { error:'기존 구글 일정은 변경하지 않았어요. 구글 달력에서 확인해 주세요.' };
    if ((!explicit && !/시|:\d\d/.test(text)) || !action) return null;
    if (!explicit && !/(오늘|내일|모레|요일|\d+월)/.test(s)) return null;
    if (!explicit && /할\s*일|업무|메모|기억/.test(s)) return null;
    const repeated = /매주|매일|마다|반복/.test(s);
    const alarm = /알[람림]/.test(s);
    const red = /빨간색|빨강/.test(s);
    if (/지우|삭제|변경|수정|말아|말고|않[게고]|금지|보여|조회|공유|초대|참석자|격주|매달|매월|매년|평일|주말|까지|(?:전|뒤|후)에\s*알[림람]|\d+\s*분\s*(?:전|뒤|후)/.test(s)) {
      return { error: '조건을 그대로 적용할 수 없어 아직 저장하지 않았어요. 날짜와 시작 시간을 정해 새 일정을 하나씩 요청해 주세요.' };
    }
    if (!google && (repeated || alarm || red)) return { error: '반복·알림·색 지정은 구글 달력에서 지원해요. 요청 앞에 “구글 달력에”를 붙여 다시 보내 주세요. 아직 저장하지 않았어요.' };
    const base = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) + 'T00:00:00Z');
    // The existing date parser uses device-local date methods. Pass Seoul’s
    // calendar date as a local wall clock so dates agree across phone time zones.
    const localBase = new Date(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate());
    const date = global.ChorokiNLU.extractDateTime(repeated ? text.replace(/[일월화수목금토]요일(?:와|과|에|마다)?/g, ' ') : text, localBase);
    const tags = [...s.matchAll(/([일월화수목금토])요일/g)].map(x => x[1]);
    const compact = repeated && s.match(/(?:매주\s*|\s)([일월화수목금토](?:\s*[,·/와과]?\s*[일월화수목금토]){0,6})(?=\s*(?:요일|마다|반복|오전|오후|\d|$))/);
    if (compact) tags.push(...compact[1].match(/[일월화수목금토]/g));
    const selected = [...new Set(tags)];
    if ((!date.dateFound && !repeated) || (repeated && !/매일/.test(s) && selected.length === 0) || !date.timeFound) {
      return { error: '날짜와 시작 시간을 알려 주세요. 예: “내일 오후 세 시 병원 일정 추가”. 반복 일정에는 요일도 넣어 주세요.' };
    }
    let startDate = date.date;
    if (repeated && !/매일/.test(s)) {
      const hasExplicitDate = /오늘|내일|모레|글피|\d+\s*월\s*\d+\s*일/.test(s);
      const first = hasExplicitDate ? new Date(startDate + 'T00:00:00Z') : new Date(base);
      const h = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
      if (dateKey(first) === dateKey(base) && date.time <= h) first.setUTCDate(first.getUTCDate()+1);
      while (!selected.includes(weekdays[first.getUTCDay()])) first.setUTCDate(first.getUTCDate()+1);
      startDate = dateKey(first);
    }
    if (!/(?:오전|오후|아침|저녁|밤|낮|새벽)/.test(s) && /(?:^|\D)(?:0?[1-9]|1[0-2])\s*(?:시|:)/.test(text)) {
      return { error: '오전인지 오후인지 알려 주세요. 아직 저장하지 않았어요.' };
    }
    let title = date.rest.replace(/(?:구글|google)\s*(?:캘린더|달력|일정)(?:에다가|에|으로|로)?/gi, ' ')
      .replace(/(?:를|을)?\s*(?:일정|스케줄|달력|약속)(?:에다가|에|으로|로|을|를)?\s*(?=추가|등록|잡아|넣어|적어|저장|기록|$)/g, ' ')
      .replace(/[일월화수목금토]요일(?:와|과|에|마다)?/g,' ')
      .replace(compact ? compact[1] : /$^/, ' ')
      .replace(/(?:매주|매일|마다|반복|빨간색(?:으로)?|빨강(?:으로)?|부터|알[람림]\s*(?:울리게|도|켜고|켜서)?|다\s*넣어(?:\s*줘)?)/g, ' ')
      .replace(/(?:추가|등록|잡아|넣어|적어|저장|기록)(?:\s*(?:해\s*)?(?:줘|주세요))?\s*$/g,' ')
      .replace(/(?:이라고|라고|을|를)\s*$/,' ').replace(/\s+/g,' ').trim();
    if (!title || title === '일정') return { error: '어떤 일정인지 이름도 알려 주세요. 아직 저장하지 않았어요.' };
    return { title, date: startDate, time: date.time, google, alarm, red, recurrence: repeated ?
      (/매일/.test(s) ? 'RRULE:FREQ=DAILY' : 'RRULE:FREQ=WEEKLY;BYDAY=' + selected.map(d => dayCodes[weekdays.indexOf(d)]).join(',')) : '' };
  }
  global.ChorokiRequests = { readCalendar };
})(window);
