/* ============================================================
   초록이 CHOROKI — morning.js
   매일 아침 반복되는 '앞단 작업' 프리셋과 자체 검수.
     · 05:00  10채널 아침 쇼츠 기획·대본
     · 05:15  썸네일 후킹 카피·유튜브 제목
     · 05:30  빛든강·Music top2010 음악 영상 기획
   ChatGPT 예약 작업과 같은 지침이며, 앱에서는 버튼 한 번으로
   지침을 AI에 보내거나 복사하고, 결과를 자동으로 검수합니다.
   데이터는 이 브라우저(localStorage)에만 저장됩니다.
   ============================================================ */
(function (global) {
  'use strict';

  var KEY = 'choroki.morning.v1';

  var CHANNELS = [
    '빛든강', '빛든기도', '빛든말씀', '역대급간증', 'Disciple John3',
    '경제보너스', '삼둥3합', '쌈둥하우스', '빛든명언', 'Music top2010'
  ];

  /* ---------------- 프리셋 지침 ---------------- */
  var PRESETS = [
    {
      id: 'p1',
      time: '05:00',
      icon: '🌅',
      title: '10채널 아침 쇼츠 기획·대본',
      sub: '10채널 10편 · 후킹 제목·대본·성경 장절·블로그 [선물] 초안',
      checks: ['channels', 'verses', 'forbidden', 'numbers', 'selfcheck'],
      prompt: [
        '[매일 아침 05:00 · 10채널 쇼츠 앞단 기획] — 🎬 SNS·쇼츠·블로그 총괄방 규칙으로 작업합니다.',
        '',
        '오늘은 {오늘} ({요일})입니다.',
        '전상숙(빛든강) 대표님의 유튜브 10채널에 오늘 아침 올릴 쇼츠 10편의 \'글 작업\'만 해 주세요. 이미지·영상 생성은 하지 않습니다(크레딧 절약).',
        '',
        '■ 채널 10개(순서 고정)',
        '1 빛든강 – 음악(찬양·연주곡), 내레이션 없이 음악만',
        '2 빛든기도 – 기독교(기도)',
        '3 빛든말씀 – 기독교(말씀·성경)',
        '4 역대급간증 – 기독교(성경 인물 간증)',
        '5 Disciple John3 – 영어 기독교, 100% 영문·원어민 발음',
        '6 경제보너스 – 경제 정보',
        '7 삼둥3합 – 집밥 요리 앱 홍보',
        '8 쌈둥하우스 – 쇼핑(쿠팡 상품 소개)',
        '9 빛든명언 – 명언',
        '10 Music top2010 – 음악(영어권), 내레이션 없이 음악만',
        '',
        '■ 채널마다 이 형식으로',
        '① 후킹 제목(40자 이내) + 유튜브 제목 + 설명란 3줄 + 해시태그 5개',
        '② 첫 7초 후킹 대본: 실제 사진·영상으로 찍을 수 있는 한 장면·한 문장',
        '③ 15~30초 대본: 장면 6~8개, 장면마다 12~18자 자막 + 내레이션 문장 + 그 장면에 넣을 소재(가족·삼둥·호야 캐릭터 / 음식 인포그래픽 / 실제 상품 사진 중 지정)',
        '④ 성경 구절: 자막은 (고전12:3절) 형식, 읽는 발음은 "고린도전서 십이장 삼절"처럼 한자어 한글로 함께',
        '⑤ 목소리: 기독교는 차분한 남자(빛든기도 목소리 기준)나 자연스러운 여자 중 한 명만. 숫자는 아라비아 숫자로 쓰고 발음표기(2010 → "이천십")를 따로 적기',
        '⑥ 댓글 유도 한 줄: 기독교는 묵상·아멘·기도제목, 쇼핑은 "쌈둥하우스 2번" 안내 + https://link.inpock.co.kr/pstk3 + 공정위 문구',
        '⑦ 블로그 [선물] 초안: 제목 1개 + 3줄 소개(받아 갈 자료가 분명히 보이게)',
        '',
        '■ 절대 금지(0건)',
        '· 촛불, 초가집·기와집, 실내 눈 내림, 어두운 갈색톤',
        '· 글자만 있는 화면으로 끝내기(캐릭터·음식 인포그래픽·실제 사진으로 채울 것)',
        '· 5명 정면 일렬 증명사진 구도, 예수님 형상, 낯선 실사 사람, 팔3개·손가락6개 같은 신체 오류 구도',
        '· 찬양·기독교 영상에 쇼핑·판매 멘트(쇼핑은 쌈둥하우스·삼둥3합에만), 쌈둥하우스 수수료 음성 낭독',
        '· 빛든강·Music top2010에 내레이션',
        '· AI 상투어, 같은 성경 구절 반복(이 대화에서 이미 쓴 구절은 피하고 새 구절로)',
        '',
        '■ 맨 끝에 "오늘의 자체 점검"으로 10편 각각 위 금지 항목 0건인지 한 줄씩, 그리고 오늘 쓴 성경 구절 목록을 적어 주세요.',
        '',
        '■ 추가: \'쌈둥하우스 2번\'과 제품 번호·수수료 문구는 화면 자막으로만 두고 내레이션에서는 읽지 않습니다(\'2번\'이 \'이번\'으로 들리지 않게). 음악 채널(빛든강)은 성경 묵상 낭독도 넣지 않습니다.',
        '{최근구절}'
      ].join('\n')
    },
    {
      id: 'p2',
      time: '05:15',
      icon: '🎨',
      title: '썸네일 후킹 카피·유튜브 제목 세트',
      sub: '채널별 카피 2안·제목 2안·SNS 첫 줄·4대 레퍼런스 공식',
      checks: ['channels', 'forbidden', 'numbers', 'formula'],
      prompt: [
        '🎨 매일 아침 05:15 · 썸네일 후킹 카피 + 유튜브 제목 세트 (🎨 썸네일 전용방 규칙)',
        '',
        '오늘은 {오늘} ({요일})입니다.',
        '전상숙(빛든강) 대표님이 오늘 올릴 쇼츠 10편과 롱폼 1편의 썸네일 카피·유튜브 제목만 \'글자\'로 만들어 주세요. 이미지 생성은 하지 않습니다(크레딧 절약).',
        '',
        '■ 채널 10개: 빛든강 · 빛든기도 · 빛든말씀 · 역대급간증 · Disciple John3 · 경제보너스 · 삼둥3합 · 쌈둥하우스 · 빛든명언 · Music top2010',
        '',
        '■ 썸네일 공식 4가지 (대표님이 고른 레퍼런스)',
        '① 감정 후킹(Country Pulse) — 보는 순간 마음이 움직이는 한 문장',
        '② 검색형 제목 + 시원한 굵은 타이포(몽렉싱피아노)',
        '③ 밝은 여백 + 손글씨(Worship Flow)',
        '④ 시적인 한 줄(EmberClassic)',
        '편마다 어느 공식을 썼는지 표시해 주세요.',
        '',
        '■ 금지',
        '· "2시간", "연주곡 모음", "잔잔한 피아노"처럼 시간·곡목만 나열하는 밍밍한 카피',
        '· 후킹 없이 정보만 적은 제목',
        '· 촛불·초가집·기와집·실내 눈 내림·어두운 갈색톤, 낯선 실사 사람, 예수님 형상, 5명 정면 일렬',
        '· 글자 뭉개짐·겹침(특히 \'한마디\'가 \'힌마디\'로 보이는 것), 얼굴 가림, 작은 글씨',
        '· 다른 채널 로고 섞기(그 채널 로고만)',
        '',
        '■ 편마다 이렇게',
        '· 썸네일 카피 2안 (큰 글씨 6~12자, 2줄 이내, 숫자는 숫자로)',
        '· 유튜브 제목 2안 (40자 이내, 후킹 + 검색어)',
        '· 스레드·인스타·페북 첫 줄 1개',
        '· 적용 공식 ①~④ 표시',
        '',
        '■ 맨 끝에 "오늘부터 모든 SNS에 쓰는 썸네일 공식" 5줄 요약을 붙여 주세요.'
      ].join('\n')
    },
    {
      id: 'p3',
      time: '05:30',
      icon: '🎶',
      title: '빛든강·Music top2010 음악 영상 기획',
      sub: '오늘의 음악 영상 1편 + 주간 바이럴 리서치 3건',
      checks: ['forbidden', 'numbers', 'narration'],
      prompt: [
        '🎶 매일 아침 05:30 · 빛든강·Music top2010 음악 영상 기획 (✝️ 빛든강 · 🎶 Music top2010 규칙)',
        '',
        '오늘은 {오늘} ({요일})입니다.',
        '전상숙(빛든강) 대표님의 음악 채널에 오늘 올릴 음악 영상 1편의 기획안을 만들어 주세요. 이미지·영상 제작은 하지 않습니다(크레딧 절약).',
        '',
        '■ 기본 규칙',
        '· 음악 채널은 절대 말하지 않습니다 — 내레이션 없이 음악만(특별 주문이 있을 때만 예외)',
        '· 하단 중앙에 슬림한 흰 음악 바(폭 450px), 화면을 가리지 않게',
        '· 자막·감상 문구는 최소로, 숫자는 숫자로',
        '· "가사 없는" 같은 어색한 문구는 쓰지 않습니다',
        '· 썸네일은 새로 디자인하지 말고 원래 디자인에서 지정한 부분만 바꿉니다',
        '',
        '■ 오늘의 기획 (이 형식으로)',
        '1. 테마·시간대 (새벽 / 잠들기 전 / 주말 아침 / 성탄 등, 어제와 겹치지 않게)',
        '2. 곡 구성: 보유 음악(찬양·연주곡 19곡, 뮤직티 곡) 중 8~12곡 순서와 총 길이(1~2시간)',
        '3. 제목 2안 (후킹 + 검색어, Music top2010은 100% 영문)',
        '4. 썸네일 카피 2안 (감정 후킹, 숫자는 숫자로)',
        '5. 설명란 초안(곡 목록·타임스탬프·해시태그)',
        '6. 재생목록 이름과 추가 위치',
        '7. 토요일이면 시편 10곡 묶음 15주 시리즈의 이번 주차 곡 목록 추가',
        '',
        '■ 리서치 (매일 1회)',
        '이번 주 유튜브에서 잘 나간 음악 롱폼·플레이리스트 3개를 찾아 제목·썸네일 문구·후킹 방식을 한 줄씩 요약. 벤치마크: Eloria Art, 램프의 순정, Lampheart.',
        '',
        '■ 금지',
        '촛불·초가집·기와집·실내 눈 내림·어두운 갈색톤, 낯선 실사 사람, 예수님 형상, 5명 정면 일렬, 슬픈 톤(12월은 화사하게), 시간·연주곡만 적는 밍밍한 썸네일.'
      ].join('\n')
    }
  ];

  function preset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  /* ---------------- 날짜 ---------------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function todayKey() {
    try {
      return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
  }

  function weekday() {
    try {
      return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' }).format(new Date());
    } catch (e) {
      return ['일', '월', '화', '수', '목', '금', '토'][new Date().getDay()];
    }
  }

  function dateLabel() {
    var t = todayKey();
    return t + ' (' + weekday() + ')';
  }

  function daysBetween(a, b) {
    var A = new Date(a + 'T00:00:00'); var B = new Date(b + 'T00:00:00');
    return Math.round((B - A) / 86400000);
  }

  /* ---------------- 저장 ---------------- */
  var mem = null;

  function blank() { return { days: {}, verses: [] }; }

  function read() {
    if (mem) return mem;
    try {
      var raw = global.localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      mem = parsed && typeof parsed === 'object' ? parsed : blank();
    } catch (e) { mem = blank(); }
    if (!mem.days || typeof mem.days !== 'object') mem.days = {};
    if (!Array.isArray(mem.verses)) mem.verses = [];
    return mem;
  }

  function write() {
    try { global.localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 저장 공간 부족 */ }
  }

  function dayOf(date) {
    var d = read();
    var k = date || todayKey();
    if (!d.days[k]) d.days[k] = { sent: {}, outputs: {} };
    return d.days[k];
  }

  function prune() {
    var d = read();
    var today = todayKey();
    Object.keys(d.days).forEach(function (k) {
      if (daysBetween(k, today) > 10) delete d.days[k];
    });
    d.verses = d.verses.filter(function (v) { return daysBetween(v.date, today) <= 60; });
  }

  /* ---------------- 프롬프트 만들기 ---------------- */
  function recentVerseList(days) {
    var d = read();
    var today = todayKey();
    var seen = {};
    var out = [];
    d.verses.forEach(function (v) {
      if (daysBetween(v.date, today) > (days || 30)) return;
      if (seen[v.ref]) return;
      seen[v.ref] = 1;
      out.push(v.ref);
    });
    return out;
  }

  function verseBlock(days) {
    var list = recentVerseList(days || 30);
    if (!list.length) {
      return '■ 아직 기록된 성경 구절이 없습니다. 오늘 쓴 구절은 앱에 저장해 두면 다음 날 겹치지 않게 피합니다.';
    }
    return '■ 이미 쓴 성경 구절(겹치지 않게 새 구절로): ' + list.join(' · ');
  }

  function buildPrompt(id) {
    var p = preset(id);
    if (!p) return '';
    return p.prompt
      .replace(/\{오늘\}/g, todayKey())
      .replace(/\{요일\}/g, weekday())
      .replace(/\{최근구절\}/g, verseBlock(30));
  }

  /* ---------------- 진행 상태 ---------------- */
  function statusOf(id) {
    var day = dayOf();
    var c = day.checks && day.checks[id];
    if (c) return c.issues === 0 ? 'ok' : 'issues';
    if (day.outputs && day.outputs[id]) return 'output';
    if (day.sent && day.sent[id]) return 'sent';
    return 'none';
  }

  function progress() {
    var done = 0, started = 0;
    PRESETS.forEach(function (p) {
      var s = statusOf(p.id);
      if (s === 'ok') done++;
      if (s !== 'none') started++;
    });
    return { done: done, total: PRESETS.length, started: started };
  }

  function markSent(id) {
    var day = dayOf();
    day.sent[id] = new Date().toISOString();
    write();
  }

  function setOutput(id, text) {
    var day = dayOf();
    var t = String(text || '');
    if (t.length > 60000) t = t.slice(0, 60000) + '\n…(길어서 앞부분만 저장)';
    day.outputs[id] = { at: new Date().toISOString(), text: t };
    day.sent[id] = day.sent[id] || day.outputs[id].at;
    prune();
    write();
  }

  function output(id) {
    var day = dayOf();
    return day.outputs && day.outputs[id] ? day.outputs[id] : null;
  }

  function checked(id) {
    var day = dayOf();
    return day.checks && day.checks[id] ? day.checks[id] : null;
  }

  function resetToday() {
    var d = read();
    delete d.days[todayKey()];
    write();
  }

  /* ---------------- 성경 구절 ---------------- */
  var BOOKS = {
    '창세기': '창', '출애굽기': '출', '레위기': '레', '민수기': '민', '신명기': '신',
    '여호수아': '수', '사사기': '삿', '룻기': '룻', '사무엘상': '삼상', '사무엘하': '삼하',
    '열왕기상': '왕상', '열왕기하': '왕하', '역대상': '대상', '역대하': '대하', '에스라': '스',
    '느헤미야': '느', '에스더': '에', '욥기': '욥', '시편': '시', '잠언': '잠',
    '전도서': '전', '아가': '아', '이사야': '사', '예레미야': '렘', '예레미야애가': '애',
    '에스겔': '겔', '다니엘': '단', '호세아': '호', '요엘': '욜', '아모스': '암',
    '오바댜': '옵', '요나': '욘', '미가': '미', '나훔': '나', '하박국': '합',
    '스바냐': '습', '학개': '학', '스가랴': '슥', '말라기': '말', '마태복음': '마',
    '마가복음': '막', '누가복음': '눅', '요한복음': '요', '사도행전': '행', '로마서': '롬',
    '고린도전서': '고전', '고린도후서': '고후', '갈라디아서': '갈', '에베소서': '엡',
    '빌립보서': '빌', '골로새서': '골', '데살로니가전서': '살전', '데살로니가후서': '살후',
    '디모데전서': '딤전', '디모데후서': '딤후', '디도서': '딛', '빌레몬서': '몬',
    '히브리서': '히', '야고보서': '약', '베드로전서': '벧전', '베드로후서': '벧후',
    '요한일서': '요일', '요한이서': '요이', '요한삼서': '요삼', '유다서': '유', '요한계시록': '계',
    '창': '창', '출': '출', '레': '레', '민': '민', '신': '신', '수': '수', '삿': '삿', '룻': '룻',
    '삼상': '삼상', '삼하': '삼하', '왕상': '왕상', '왕하': '왕하', '대상': '대상', '대하': '대하',
    '스': '스', '느': '느', '에': '에', '욥': '욥', '시': '시', '잠': '잠', '전': '전', '아': '아',
    '사': '사', '렘': '렘', '애': '애', '겔': '겔', '단': '단', '호': '호', '욜': '욜', '암': '암',
    '옵': '옵', '욘': '욘', '미': '미', '나': '나', '합': '합', '습': '습', '학': '학', '슥': '슥',
    '말': '말', '마': '마', '막': '막', '눅': '눅', '요': '요', '행': '행', '롬': '롬',
    '고전': '고전', '고후': '고후', '갈': '갈', '엡': '엡', '빌': '빌', '골': '골',
    '살전': '살전', '살후': '살후', '딤전': '딤전', '딤후': '딤후', '딛': '딛', '몬': '몬',
    '히': '히', '약': '약', '벧전': '벧전', '벧후': '벧후', '요일': '요일', '요이': '요이',
    '요삼': '요삼', '유': '유', '계': '계'
  };

  var BOOK_KEYS = Object.keys(BOOKS).sort(function (a, b) { return b.length - a.length; });
  var BOOK_PATTERN = BOOK_KEYS.join('|');

  function versesIn(text) {
    var src = String(text || '');
    var re = new RegExp('(' + BOOK_PATTERN + ')\\s*(\\d{1,3})\\s*[:：]\\s*(\\d{1,3})\\s*절?', 'g');
    var out = [];
    var m;
    while ((m = re.exec(src)) !== null) {
      var book = m[1];
      var ch = parseInt(m[2], 10);
      var vs = parseInt(m[3], 10);
      if (!book || !ch || !vs) continue;
      out.push({
        ref: BOOKS[book] + ' ' + ch + ':' + vs,
        key: BOOKS[book] + ch + ':' + vs,
        ch: ch,
        v: vs,
        index: m.index,
        end: m.index + m[0].length
      });
      if (out.length > 80) break;
    }
    return out;
  }

  /* ---------------- 숫자 한글 읽기 ---------------- */
  var DIG = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  var SMALL = ['', '십', '백', '천'];
  var BIG = ['', '만', '억', '조', '경'];

  function read4(n) {
    var s = String(n), len = s.length, out = '';
    for (var i = 0; i < len; i++) {
      var v = parseInt(s.charAt(i), 10);
      if (!v) continue;
      out += (v === 1 ? '' : DIG[v]) + SMALL[len - 1 - i];
    }
    return out;
  }

  function readNumber(n) {
    n = Math.floor(Math.abs(Number(n)));
    if (!n) return '영';
    var groups = [], s = String(n);
    while (s.length) { groups.push(s.slice(-4)); s = s.slice(0, -4); }
    var out = '';
    for (var i = groups.length - 1; i >= 0; i--) {
      var g = parseInt(groups[i], 10);
      if (!g) continue;
      out += read4(g) + BIG[i];
    }
    return out || '일';
  }

  /* ---------------- 금지 항목 ---------------- */
  var FORBIDDEN = [
    { term: '촛불', why: '4대 금지 소재' },
    { term: '초가집', why: '4대 금지 소재' },
    { term: '기와집', why: '4대 금지 소재' },
    { term: '실내 눈', why: '4대 금지 소재' },
    { term: '눈이 내리', why: '4대 금지 소재' },
    { term: '눈 내림', why: '4대 금지 소재' },
    { term: '어두운 갈색', why: '4대 금지 색감' },
    { term: '갈색 톤', why: '4대 금지 색감' },
    { term: '갈색톤', why: '4대 금지 색감' },
    { term: '증명사진', why: '5명 일렬 구도' },
    { term: '예수님 형상', why: '인물 구도 금지' },
    { term: '예수 그림', why: '인물 구도 금지' },
    { term: '예수님 그림', why: '인물 구도 금지' },
    { term: '힌마디', why: '글자 뭉개짐(한마디)' },
    { term: '글자만', why: '글자만 있는 화면' },
    { term: '연주곡 모음', why: '밍밍한 썸네일 카피' },
    { term: '잔잔한 피아노', why: '밍밍한 썸네일 카피' }
  ];

  var FORBIDDEN_PATTERNS = [
    { re: /2시간\s*(찬양|연주|피아노|모음)/, why: '밍밍한 썸네일 카피(2시간 나열)' },
    { re: /가사\s*없는/, why: '어색한 문구(가사 없는)' },
    { re: /이번\s*번\s*상품/, why: '제품 번호 낭독 위험' }
  ];

  function skipLine(line) {
    return /금지|쓰지 않|사용하지|피할|빼고|0\s*건|없음|미사용|점검/.test(line);
  }

  function scanForbidden(text) {
    var hits = [];
    String(text || '').split(/\r?\n/).forEach(function (line, i) {
      var l = line.trim();
      if (!l || skipLine(l)) return;
      FORBIDDEN.forEach(function (f) {
        if (l.indexOf(f.term) !== -1) hits.push({ line: i + 1, term: f.term, why: f.why, sample: l.slice(0, 70) });
      });
      FORBIDDEN_PATTERNS.forEach(function (p) {
        if (p.re.test(l)) hits.push({ line: i + 1, term: l.match(p.re)[0], why: p.why, sample: l.slice(0, 70) });
      });
    });
    return hits;
  }

  /* ---------------- 검수 ---------------- */
  function normChannel(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

  function missingChannels(text) {
    var t = normChannel(text);
    return CHANNELS.filter(function (c) { return t.indexOf(normChannel(c)) === -1; });
  }

  function duplicateVerses(verses) {
    var recent = recentVerseList(30);
    var seen = {};
    var dup = [];
    verses.forEach(function (v) {
      if (seen[v.key]) dup.push({ ref: v.ref, why: '이 결과 안에서 반복' });
      else if (recent.indexOf(v.ref) !== -1) dup.push({ ref: v.ref, why: '최근 30일 안에 이미 사용' });
      seen[v.key] = 1;
    });
    return dup;
  }

  function verselessReading(text, verses) {
    var out = [];
    verses.forEach(function (v) {
      var near = String(text).slice(Math.max(0, v.index - 20), v.end + 60);
      var needCh = readNumber(v.ch) + '장';
      var needV = readNumber(v.v) + '절';
      if (near.indexOf(needCh) === -1 || near.indexOf(needV) === -1) {
        out.push({ ref: v.ref, need: needCh + ' ' + needV });
      }
    });
    return out;
  }

  function numberIssues(text, verses) {
    var src = String(text);
    var out = [];
    var re = /\d{3,}/g, m;
    var verseRanges = verses.map(function (v) { return [v.index, v.end]; });
    while ((m = re.exec(src)) !== null) {
      var start = m.index;
      var n = parseInt(m[0], 10);
      if (!n) continue;
      var inVerse = verseRanges.some(function (r) { return start >= r[0] - 1 && start <= r[1]; });
      if (inVerse) continue;
      var before = src.charAt(start - 1), after = src.charAt(start + m[0].length);
      if (before === '-' || after === '-' || after === ':' || before === ':' || after === '.') continue;
      if (/[A-Za-z]/.test(before)) continue;   /* top2010 같은 채널명·영문 표기는 건너뜀 */
      if (n < 100) continue;
      var read = readNumber(n);
      if (src.indexOf(read) !== -1) continue;
      out.push({ number: m[0], read: read });
      if (out.length > 12) break;
    }
    return out;
  }

  function check(id, text) {
    var p = preset(id);
    var src = String(text || '');
    var items = [];
    var verses = versesIn(src);
    var issues = 0;

    function add(level, label, detail) {
      items.push({ level: level, label: label, detail: detail });
      if (level === 'fail') issues++;
    }

    if (!src.trim()) {
      add('fail', '결과가 비어 있습니다', '생성 결과나 붙여넣은 내용이 없습니다.');
      return finish(id, items, verses, issues);
    }
    var lines = src.split(/\r?\n/).filter(function (l) { return l.trim(); }).length;
    add('ok', '분량', lines + '줄 · ' + src.length.toLocaleString() + '자');

    if (!p) return finish(id, items, verses, issues);

    if (p.checks.indexOf('channels') !== -1) {
      var miss = missingChannels(src);
      if (miss.length) add('fail', '채널 누락 ' + miss.length + '개', miss.join(', '));
      else add('ok', '채널 10개', '10채널이 모두 들어 있습니다.');
    }

    if (p.checks.indexOf('forbidden') !== -1) {
      var hits = scanForbidden(src);
      if (hits.length) {
        add('fail', '금지 항목 ' + hits.length + '건',
          hits.slice(0, 8).map(function (h) { return h.term + '(' + h.why + ') ' + h.line + '번째 줄'; }).join(' / ') +
          (hits.length > 8 ? ' 외 ' + (hits.length - 8) + '건' : ''));
      } else add('ok', '4대 금지·구도', '금지 소재 0건');
    }

    if (p.checks.indexOf('verses') !== -1) {
      if (!verses.length) {
        add('fail', '성경 장절 없음', '자막용 장절 (고전12:3절) 형식이 보이지 않습니다.');
      } else {
        var dup = duplicateVerses(verses);
        if (dup.length) {
          add('fail', '성경 구절 중복 ' + dup.length + '건',
            dup.map(function (d) { return d.ref + '(' + d.why + ')'; }).join(' / ') + ' — 새 구절로 바꿔 주세요.');
        } else {
          add('ok', '성경 구절', verses.length + '개 · 최근 30일과 겹치지 않음');
        }
        var noRead = verselessReading(src, verses);
        if (noRead.length) {
          add('warn', '한글 발음 표기 확인 ' + noRead.length + '건',
            noRead.slice(0, 6).map(function (n) { return n.ref + ' → "' + n.need + '"'; }).join(' / '));
        } else add('ok', '한자어 한글 발음', '장·절 발음 표기가 함께 있습니다.');
      }
    }

    if (p.checks.indexOf('numbers') !== -1) {
      var nums = numberIssues(src, verses);
      if (nums.length) {
        add('warn', '숫자 발음표기 확인 ' + nums.length + '건',
          nums.slice(0, 6).map(function (n) { return n.number + ' → "' + n.read + '"'; }).join(' / '));
      } else add('ok', '숫자 표기', '아라비아 숫자 + 발음표기 확인');
    }

    if (p.checks.indexOf('selfcheck') !== -1) {
      if (/자체\s*점검/.test(src)) add('ok', '자체 점검표', '끝에 자체 점검표가 있습니다.');
      else add('fail', '자체 점검표 없음', '"오늘의 자체 점검" 표를 끝에 붙여 달라고 다시 요청하세요.');
    }

    if (p.checks.indexOf('formula') !== -1) {
      var formulas = ['Country Pulse', '몽렉싱피아노', 'Worship Flow', 'EmberClassic'];
      var used = formulas.filter(function (f) { return normChannel(src).indexOf(normChannel(f)) !== -1; });
      if (used.length >= 2) add('ok', '4대 레퍼런스 공식', used.length + '개 공식이 표시되어 있습니다.');
      else add('warn', '공식 표시 확인', '썸네일 공식(①Country Pulse ②몽렉싱피아노 ③Worship Flow ④EmberClassic) 표시가 적습니다.');
    }

    if (p.checks.indexOf('narration') !== -1) {
      var nar = String(src).split(/\r?\n/).filter(function (l) {
        return /내레이션/.test(l) && !/없|금지|안 |하지 않|무내레이션/.test(l);
      });
      if (nar.length) add('warn', '무내레이션 확인', '내레이션 문장으로 보이는 줄 ' + nar.length + '개 — 음악 채널은 내레이션 없이 음악만입니다.');
      else add('ok', '무내레이션', '내레이션 문장이 없습니다.');
    }

    return finish(id, items, verses, issues);
  }

  function finish(id, items, verses, issues) {
    var result = {
      id: id,
      at: new Date().toISOString(),
      items: items,
      verses: verses.map(function (v) { return { ref: v.ref, key: v.key }; }),
      issues: issues,
      ok: issues === 0
    };
    if (id) {
      var day = dayOf();
      if (!day.checks) day.checks = {};
      day.checks[id] = { at: result.at, issues: issues, ok: result.ok, verses: result.verses.map(function (v) { return v.ref; }) };
      write();
    }
    return result;
  }

  function commitVerses(refs) {
    var d = read();
    var today = todayKey();
    var have = {};
    d.verses.forEach(function (v) { have[v.ref + v.date] = 1; });
    (refs || []).forEach(function (ref) {
      var r = String(ref || '').trim();
      if (!r) return;
      if (have[r + today]) return;
      have[r + today] = 1;
      d.verses.push({ ref: r, date: today });
    });
    prune();
    write();
    return recentVerseList(30).length;
  }

  function clearVerses() {
    var d = read();
    d.verses = [];
    write();
  }

  global.ChorokiMorning = {
    PRESETS: PRESETS,
    CHANNELS: CHANNELS,
    preset: preset,
    todayKey: todayKey,
    dateLabel: dateLabel,
    buildPrompt: buildPrompt,
    verseBlock: verseBlock,
    recentVerseList: recentVerseList,
    statusOf: statusOf,
    progress: progress,
    markSent: markSent,
    setOutput: setOutput,
    output: output,
    checked: checked,
    resetToday: resetToday,
    check: check,
    versesIn: versesIn,
    readNumber: readNumber,
    commitVerses: commitVerses,
    clearVerses: clearVerses
  };
})(window);
