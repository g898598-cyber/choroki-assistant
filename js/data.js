/* ============================================================
   초록이 CHOROKI — data.js
   모듈 · 외부 서비스 · 무료 기술 검토표의 단일 출처.
   앱 화면과 문서(docs/무료_기술_검토표.md)가 같은 내용을 사용합니다.
   ============================================================ */
(function (global) {
  'use strict';

  /* 업무 8단계 상태 */
  var STATUS = [
    { key: 'received', label: '지시 접수', short: '접수', hint: '요청이 등록되었습니다.' },
    { key: 'planning', label: '계획 수립', short: '계획', hint: '단계별 계획을 만듭니다.' },
    { key: 'running',  label: '실행 중',   short: '실행', hint: '단계를 하나씩 진행합니다.' },
    { key: 'awaiting', label: '승인 대기', short: '승인', hint: '사용자 확인을 기다립니다.' },
    { key: 'error',    label: '오류 발생', short: '오류', hint: '문제가 기록되었습니다.' },
    { key: 'retry',    label: '재시도',    short: '재시도', hint: '다시 실행할 준비가 되었습니다.' },
    { key: 'review',   label: '검수 중',   short: '검수', hint: '결과를 검수합니다.' },
    { key: 'done',     label: '완료',      short: '완료', hint: '업무가 끝났습니다.' }
  ];
  var STATUS_MAP = {};
  STATUS.forEach(function (s, i) { s.index = i; STATUS_MAP[s.key] = s; });

  /* 12개 전문 모듈 */
  var MODULES = [
    {
      key: 'general', name: '총괄', icon: '◎',
      desc: '여러 모듈의 업무를 한곳에서 배분하고 진행 상황을 모읍니다.',
      local: '업무 등록·배분·진행률·승인 관리',
      needs: '외부 실행 자동화는 각 모듈의 연동 조건을 따릅니다.'
    },
    {
      key: 'dev', name: '개발', icon: '</>',
      desc: '앱·웹 기능을 설계하고 코드 작업 단위로 나눕니다.',
      local: '요구사항 정리·작업 분해·체크리스트·결과 기록',
      needs: '실제 코드 반영은 GitHub 연동(토큰) 또는 사용자가 직접 붙여넣기.'
    },
    {
      key: 'design', name: '디자인', icon: '◐',
      desc: '화면 구성, 색, 타이포그래피, 이미지 시안을 정리합니다.',
      local: '시안 목록·피드백 기록·버전 메모',
      needs: '이미지 생성은 외부 도구가 필요합니다(무료 키 또는 직접 제작).'
    },
    {
      key: 'video', name: '영상', icon: '▶',
      desc: '쇼츠·릴스 기획, 대본, 자막, 렌더링·업로드까지 관리합니다.',
      local: '대본 초안·장면 나누기·쇼츠 실제 렌더링(.mp4/.webm)·YouTube 업로드',
      needs: '업로드는 Google OAuth 연결 + YouTube Data API 쿼터가 필요합니다.'
    },
    {
      key: 'music', name: '음악', icon: '♪',
      desc: '찬양·음원 제작과 유통, 정산 일정을 챙깁니다.',
      local: '곡 목록·유통 일정·정산 체크',
      needs: '음원 생성·유통사 업로드는 각 서비스 계정으로 직접.'
    },
    {
      key: 'edu', name: '교육', icon: '✎',
      desc: '수업 자료, 학습지, 학부모 안내문을 만듭니다.',
      local: '수업 계획·자료 목차·안내문 초안',
      needs: '문서 출력·배포는 직접 또는 드라이브 연동.'
    },
    {
      key: 'life', name: '생활', icon: '⌂',
      desc: '집안일, 장보기, 가족 일정을 정리합니다.',
      local: '할 일 목록·장보기 목록·가족 일정',
      needs: '배송·주문은 쇼핑몰에서 직접 결제.'
    },
    {
      key: 'admin', name: '행정', icon: '▤',
      desc: '지원서, 신청, 서류, 마감일을 놓치지 않게 관리합니다.',
      local: '마감일·제출 서류 체크리스트·진행 상태',
      needs: '기관 사이트 제출은 로그인 후 직접(자동 제출 불가).'
    },
    {
      key: 'startup', name: '창업', icon: '◇',
      desc: '아이템 검증, 시장 조사, 실행 계획을 정리합니다.',
      local: '가설·검증 항목·일정·비용 0원 계획',
      needs: '사업자 등록·계약은 공공 서비스에서 직접.'
    },
    {
      key: 'finance', name: '재무', icon: '₩',
      desc: '수입·지출, 정산금, 환급금을 기록합니다.',
      local: '항목 기록·합계 계산·정산 일정',
      needs: '계좌·카드 조회는 금융기관 연동(오픈뱅킹)이 필요하며 무료 범위 밖.'
    },
    {
      key: 'research', name: '연구', icon: '⌕',
      desc: '자료 조사, 출처 정리, 비교표를 만듭니다.',
      local: '조사 항목·출처 메모·비교표',
      needs: '웹 검색·요약은 AI 연결 시 대화에서 수행.'
    },
    {
      key: 'qa', name: '검수', icon: '✓',
      desc: '결과물을 배포 전에 점검합니다.',
      local: '점검 항목 체크·오류 기록·승인 판단',
      needs: '자동 촬영·자동 검사는 외부 도구가 필요합니다.'
    }
  ];
  var MODULE_MAP = {};
  MODULES.forEach(function (m) { MODULE_MAP[m.key] = m; });

  /* 외부 서비스 연동 */
  var SERVICES = [
    {
      name: 'Gmail', work: '최근 메일 조회·요약 (읽기 전용)',
      status: 'ok',
      cond: 'Google OAuth 연결(클라이언트 ID + 동의) 후 실제 Gmail API 호출. 메일 발송은 이 앱에서 하지 않습니다.',
      cost: '무료'
    },
    {
      name: '네이버 메일', work: 'Gmail로 전달된 메일을 함께 조회',
      status: 'part',
      cond: '네이버 메일에서 Gmail로 전달(포워딩) 규칙을 켜면 Gmail 목록에 함께 보입니다. 브라우저가 IMAP에 직접 접속하는 것은 불가.',
      cost: '무료'
    },
    {
      name: 'Google 캘린더', work: '오늘·이번 주 일정 조회, 일정 등록',
      status: 'ok',
      cond: 'Google OAuth 연결 후 calendar.events 권한으로 실제 조회·등록. 앱 내부 일정과는 별도로 저장됩니다.',
      cost: '무료'
    },
    {
      name: 'YouTube', work: '쇼츠 영상 업로드(제목·설명·공개상태)',
      status: 'part',
      cond: 'Google OAuth 연결 + youtube.upload 권한. Google 심사 전 프로젝트는 업로드 영상이 비공개로 고정될 수 있음.',
      cost: '무료(쿼터)'
    },
    {
      name: 'Google 블로거', work: '글 작성·발행',
      status: 'ok',
      cond: 'Google OAuth 연결 + blogger 권한, 블로그 1개 이상. 발행은 실제 공개되므로 확인 후 누르세요.',
      cost: '무료'
    },
    {
      name: 'Google 드라이브', work: '파일 목록·업로드',
      status: 'part',
      cond: 'OAuth를 붙이면 가능하나 이번 범위에는 넣지 않았습니다. JSON 내보내기/가져오기로 대체.',
      cost: '무료'
    },
    {
      name: 'GitHub', work: '이슈·커밋·배포 확인',
      status: 'part',
      cond: 'Personal Access Token을 브라우저에 저장하면 REST API 호출 가능(무료). 현재 미구현.',
      cost: '무료'
    },
    {
      name: '노션', work: '페이지·데이터베이스 읽기/쓰기',
      status: 'part',
      cond: 'Integration 토큰을 브라우저에 저장하면 API 호출 가능(무료). 현재 미구현.',
      cost: '무료'
    },
    {
      name: '슬랙', work: '메시지·알림 전송',
      status: 'part',
      cond: 'Incoming Webhook URL이 있으면 브라우저에서 전송 가능(무료). 현재 미구현.',
      cost: '무료'
    },
    {
      name: '음성 인식 (STT)', work: '말로 명령·대화 입력',
      status: 'ok',
      cond: 'Web Speech API. Chrome·Edge·Safari 지원, Firefox 미지원.',
      cost: '무료'
    },
    {
      name: '음성 합성 (TTS)', work: '답변 읽어주기, 나레이션 미리듣기',
      status: 'ok',
      cond: 'speechSynthesis. 기기에 설치된 한국어 음성을 사용합니다. TTS 소리는 영상 파일에 담기지 않습니다.',
      cost: '무료'
    },
    {
      name: 'AI (Gemini·ChatGPT·Claude)', work: 'AI 답변·업무 자동 분해',
      status: 'ok',
      cond: '제공자별 키를 설정에 입력(브라우저에만 저장). Gemini는 무료 등급, OpenAI·Anthropic은 API 사용료가 따로 부과됩니다.',
      cost: '무료(한도) / 키별'
    },
    {
      name: '데이터 저장', work: '지침·기억·업무·일정·진단 결과 보관',
      status: 'ok',
      cond: '브라우저 localStorage. 기기/브라우저를 바꾸면 자동 이전되지 않아 JSON 내보내기로 옮깁니다.',
      cost: '무료'
    }
  ];

  /* 무료 기술 검토표 — 브라우저 단독(GitHub Pages) 기준 */
  var REVIEW = [
    {
      feature: '쇼츠 영상 실제 렌더링 (9:16)', state: 'ok',
      tech: 'Canvas + MediaRecorder (MP4/H.264 우선, WebM 대체)', cost: '0원',
      cond: '브라우저가 실제로 인코딩합니다. 1080×1920, 렌더링에 재생 시간만큼 걸리고 결과에 파일 크기·길이·프레임 수가 표시됩니다. Safari는 MP4, 일부 브라우저는 WebM으로 저장됩니다.'
    },
    {
      feature: '쇼츠 배경음 합성', state: 'ok',
      tech: 'Web Audio API + MediaStreamDestination', cost: '0원',
      cond: 'mp3·wav·m4a를 올리면 영상의 오디오 트랙에 실제로 담깁니다. 브라우저 읽어주기(TTS) 소리는 파일로 만들 수 없어 나레이션은 녹음 파일을 올리는 방식입니다.'
    },
    {
      feature: '다중 AI 연결 (Gemini·ChatGPT·Claude)', state: 'ok',
      tech: '각 제공자 REST API (사용자 키)', cost: 'Gemini 무료 한도 / OpenAI·Anthropic 키별 과금',
      cond: '설정에서 제공자를 고르고 키를 넣으면 대화 탭에서 그 AI가 실제로 답합니다. ChatGPT Plus 구독과 API 과금은 별개입니다. 키는 브라우저에만 저장합니다.'
    },
    {
      feature: 'Google OAuth 실제 연동', state: 'ok',
      tech: 'Google Identity Services (클라이언트 사이드 OAuth 2.0)', cost: '0원',
      cond: '사용자가 Google Cloud 콘솔에서 무료 OAuth 클라이언트 ID를 만들어 승인된 JavaScript 원본에 이 사이트 주소를 추가해야 합니다. 토큰은 탭에만 보관되고 약 1시간 뒤 만료됩니다.'
    },
    {
      feature: 'Gmail 최근 메일 조회·요약', state: 'ok',
      tech: 'Gmail API (gmail.readonly)', cost: '0원',
      cond: '연결 후 실제 메일을 읽기 전용으로 가져옵니다. 네이버 메일은 Gmail로 전달하면 함께 보입니다. 메일 발송은 이 앱에서 하지 않습니다.'
    },
    {
      feature: 'Google 캘린더 조회·일정 등록', state: 'ok',
      tech: 'Google Calendar API v3 (calendar.events)', cost: '0원',
      cond: '연결 후 오늘·이번 주 일정을 읽고, 앱의 일정을 실제 캘린더에 등록합니다. 앱 내부 일정과는 별도로 저장됩니다.'
    },
    {
      feature: 'YouTube 쇼츠 업로드', state: 'part',
      tech: 'YouTube Data API v3 resumable upload', cost: '0원(쿼터)',
      cond: '연결 + youtube.upload 권한 필요. Google 심사 전 프로젝트에서는 공개로 올려도 비공개로 고정될 수 있어 YouTube 스튜디오에서 확인해야 합니다.'
    },
    {
      feature: 'Blogger 글 발행', state: 'part',
      tech: 'Blogger API v3', cost: '0원',
      cond: '연결 + blogger 권한, 블로그 1개 이상. 발행은 실제로 공개되므로 제목·본문을 확인한 뒤 누르세요.'
    },
    {
      feature: '정해진 시간 자동 실행', state: 'ok',
      tech: 'GitHub Actions 예약(cron)', cost: '0원(월 2,000분)',
      cond: '브라우저 앱이 닫혀 있을 때는 GitHub Actions가 대신 실행합니다. 저장소에 워크플로 파일과 시크릿을 넣어야 합니다.'
    },
    {
      feature: '내 AI 성향 진단·성장 미션', state: 'ok',
      tech: '자체 8문항 계산 + Canvas 결과 카드', cost: '0원',
      cond: '자기이해를 돕는 참고 자료입니다. 심리·의학적 진단이나 채용·평가에 쓰는 도구가 아닙니다. 결과는 브라우저에만 저장되고 미션은 업무 탭에 실제 등록됩니다.'
    },
    {
      feature: '앱 배포·접속', state: 'ok',
      tech: 'GitHub Pages(정적 호스팅)', cost: '0원',
      cond: '공개 저장소 + Pages 활성화. HTTPS 자동, 월 100GB 대역폭 무료 한도.'
    },
    {
      feature: '데이터 영구 저장', state: 'ok',
      tech: 'localStorage (JSON)', cost: '0원',
      cond: '브라우저당 약 5MB. 지침·기억·업무 기록에 충분하며, 초과 시 JSON 내보내기로 백업.'
    },
    {
      feature: '음성 인식 (STT)', state: 'part',
      tech: 'Web Speech API (webkitSpeechRecognition)', cost: '0원',
      cond: 'Chrome·Edge·Safari 동작, Firefox 미지원. 마이크 권한 필요. 미지원 시 텍스트 입력으로 자동 전환.'
    },
    {
      feature: '음성 합성 (TTS)', state: 'ok',
      tech: 'speechSynthesis', cost: '0원',
      cond: '기기 내장 음성 사용. 한국어 음성이 없으면 브라우저 기본 음성으로 읽습니다.'
    },
    {
      feature: 'AI 답변·업무 자동 분해', state: 'ok',
      tech: 'Gemini API 무료 등급 (사용자 키)', cost: '0원 (무료 한도)',
      cond: 'Google AI Studio에서 무료 키 발급. 키는 브라우저에만 저장하고 저장소에는 커밋하지 않음. 한도 초과 시 유료 전환 또는 로컬 규칙 모드 사용.'
    },
    {
      feature: '키 없는 상태의 명령 처리', state: 'ok',
      tech: '자체 한국어 규칙 파서(정규식)', cost: '0원',
      cond: '일정 추가·업무 등록·기억 저장·지침 추가·조회·완료 처리를 오프라인으로 수행. 자유 대화형 답변은 불가.'
    },
    {
      feature: '업무 8단계 상태 관리', state: 'ok',
      tech: '자체 상태 머신 + localStorage', cost: '0원',
      cond: '상태 전이·진행률·실행 기록·결과물·오류 내용을 실제로 저장. 외부 작업의 자동 수행은 포함하지 않음.'
    },
    {
      feature: '일정 관리', state: 'ok',
      tech: '자체 일정 데이터 + 날짜 계산', cost: '0원',
      cond: '앱 내부 일정과 Google 캘린더 일정을 각각 다룹니다. 연결하면 앱 일정을 캘린더로 보낼 수 있습니다.'
    },
    {
      feature: 'PWA 설치·홈 화면 추가', state: 'ok',
      tech: 'manifest.json + Service Worker', cost: '0원',
      cond: 'HTTPS(GitHub Pages)에서 설치 가능. 오프라인에서도 마지막 화면이 열립니다.'
    },
    {
      feature: 'Gmail 자동 읽기·발송', state: 'part',
      tech: 'Gmail API + OAuth', cost: '0원',
      cond: '읽기·요약은 실제로 동작합니다. 발송은 일부러 넣지 않았습니다(되돌릴 수 없는 외부 행동). 필요하면 다음 단계에서 확인 후 발송으로 넣을 수 있습니다.'
    },
    {
      feature: '네이버 메일 자동 처리', state: 'no',
      tech: 'IMAP/SMTP', cost: '서버 필요',
      cond: '브라우저에서 IMAP에 직접 접속할 수 없습니다. 중계 서버(유료 또는 별도 운영)가 필요해 이번 범위에서 제외.'
    },
    {
      feature: '캘린더·드라이브 동기화', state: 'part',
      tech: 'Google Identity Services + REST', cost: '0원',
      cond: '캘린더 조회·등록은 구현했습니다. 드라이브 파일 업로드는 이번 범위에 넣지 않았습니다.'
    },
    {
      feature: '실제 결제·예약', state: 'cost',
      tech: 'PG사 결제 모듈', cost: '유료(수수료)',
      cond: '카드 정보 처리와 승인은 PG 계약과 서버가 필요합니다. 무료·정적 호스팅만으로는 불가.'
    },
    {
      feature: '기기 간 자동 동기화', state: 'cost',
      tech: '클라우드 DB (Firebase 등)', cost: '무료 한도 후 유료',
      cond: '무료 등급으로 소규모는 가능하나 계정·보안 설정이 필요. 현재는 JSON 내보내기/가져오기로 대체.'
    },
    {
      feature: '푸시 알림', state: 'cost',
      tech: 'Web Push + 서버 키', cost: '서버 필요',
      cond: '알림 발송용 서버가 필요합니다. 앱을 열었을 때의 알림 표시는 가능하나, 닫힌 앱 푸시는 미포함.'
    },
    {
      feature: 'AI 이미지 생성 (새 그림)', state: 'cost',
      tech: '외부 이미지 생성 API', cost: '키별 무료 한도/유료',
      cond: '업로드한 이미지를 영상으로 만드는 렌더링은 실제로 동작합니다. 그림 자체를 AI로 새로 그리는 기능은 외부 생성 API 키가 필요해 이번 범위에 없습니다.'
    },
    {
      feature: '파일 자동 업로드·렌더링', state: 'ok',
      tech: 'Canvas + MediaRecorder + YouTube API', cost: '0원',
      cond: '사용자가 올린 이미지로 영상을 만들어 YouTube에 올리는 것까지 실제로 됩니다. 로컬 파일을 몰래 읽거나 서버 없이 예약 업로드하는 것은 불가합니다.'
    }
  ];

  /* 바로가기 */
  var SHORTCUTS = [
    { name: 'Gmail', icon: '✉', url: 'https://mail.google.com/' },
    { name: '캘린더', icon: '▦', url: 'https://calendar.google.com/' },
    { name: '드라이브', icon: '▣', url: 'https://drive.google.com/' },
    { name: '네이버메일', icon: 'N', url: 'https://mail.naver.com/' },
    { name: 'GitHub', icon: '⌥', url: 'https://github.com/g898598-cyber' },
    { name: '유튜브 스튜디오', icon: '▶', url: 'https://studio.youtube.com/' }
  ];

  /* 로컬 규칙 파서가 쓰는 모듈 추정 키워드 */
  var MODULE_KEYWORDS = [
    { key: 'dev', words: ['앱', '코드', '개발', '버그', '깃허브', 'github', '배포', '사이트', '웹'] },
    { key: 'design', words: ['디자인', '로고', '썸네일', '색', '폰트', '이미지', '시안'] },
    { key: 'video', words: ['영상', '쇼츠', '릴스', '자막', '대본', '편집', '유튜브'] },
    { key: 'music', words: ['음악', '찬양', '음원', '곡', '노래', '디스트로키드', '수노'] },
    { key: 'edu', words: ['수업', '교육', '학습', '학생', '강의', '학부모', '교재'] },
    { key: 'life', words: ['장보기', '집안', '요리', '청소', '가족', '병원'] },
    { key: 'admin', words: ['지원', '신청', '서류', '행정', '마감', '제출', '민원'] },
    { key: 'startup', words: ['창업', '사업', '아이템', '시장', '매출', '고객'] },
    { key: 'finance', words: ['정산', '환급', '수입', '지출', '세금', '비용', '포인트'] },
    { key: 'research', words: ['조사', '연구', '자료', '비교', '분석', '검색'] },
    { key: 'qa', words: ['검수', '점검', '확인', '테스트', '오류'] }
  ];

  global.ChorokiData = {
    STATUS: STATUS,
    STATUS_MAP: STATUS_MAP,
    MODULES: MODULES,
    MODULE_MAP: MODULE_MAP,
    SERVICES: SERVICES,
    REVIEW: REVIEW,
    SHORTCUTS: SHORTCUTS,
    MODULE_KEYWORDS: MODULE_KEYWORDS
  };
})(window);
