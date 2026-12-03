# 초록이에이전트 CHOROKI AGENT

**ChatGPT 앱처럼 대화로 시키는** 개인 AI 비서 웹앱입니다. 홈은 대화창 하나이고, 하단 탭 없이 왼쪽 `☰` 메뉴로만 이동합니다.
일정·업무·기억을 관리하고, **쇼츠를 실제로 렌더링**하며, **Gemini·ChatGPT·Claude**와 **내 Google 계정**을 연결합니다.
GitHub Pages(정적 호스팅)와 브라우저 기능만 사용하며, 사용자가 키를 넣지 않으면 **추가 비용이 들지 않습니다.**

- 앱 주소: https://g898598-cyber.github.io/choroki-assistant/
- 무료 기술 검토표: [docs/무료_기술_검토표.md](docs/무료_기술_검토표.md)

## 화면 구조 (v3.0 · ChatGPT형)

- **상단 헤더(최소)** — 왼쪽 `☰` · `초록이에이전트` · 오른쪽 `새 대화`·`읽어주기`. **하단 탭바는 없습니다.**
- **홈 = 대화** — 흰 배경 · 작은 초록이 캐릭터 · “무엇을 도와드릴까요?” · 프롬프트 칩 3개 · 맨 아래 고정 입력바(`＋`·입력·마이크·전송)
- **홈 상단 컴팩트** — 업무 현황 1줄(`진행중 · 승인대기 · 완료`, 누르면 업무 화면) + 바로가기 알약 1줄(오늘 일정·쇼츠·성향·연결·설정)
- **☰ 드로어** — 새 대화 · 대화 기록 · 업무 현황 · 쇼츠 스튜디오 · 내 AI 성향 진단 · 연결 · 설정 (데스크톱은 사이드바 상시 표시, `☰`로 접기)
- **시키면 하는 대화** — 말하면 대화 말풍선 안에 실행 카드가 떠서 한 번에 엽니다.

| 이렇게 말하면 | 이렇게 됩니다 |
|---|---|
| “쇼츠 만들어 줘”, “영상 만들어 줘” | 답변 + `[🎬 쇼츠 스튜디오 열기]` 카드 |
| “내 AI 성향 진단해 줘”, “MBTI”, “쓸 것인가 말 것인가” | 답변 + `[🧠 1분 성향 진단 시작]` 카드 |
| “오늘 일정 정리해 줘” | 대화 안 오늘 일정 카드(체크·바로 추가) |
| “업무 보여줘” | 대화 안 업무 현황 카드 |
| “메일 확인” | Google 연결 안내 카드 |
| “업무 등록: …”, “기억해: …”, “내일 3시 … 일정 추가” | 실제 등록 + 결과 카드 |

## 실제로 되는 일

- **대화** — 한국어 텍스트·음성 입력, 읽어주기(TTS)
  - Gemini(무료) · ChatGPT · Claude 중 하나를 골라 키를 넣으면 실제 AI 응답 + 요청을 업무로 자동 분해
  - 키가 없으면 자체 규칙 파서로 일정·업무·기억·지침 명령을 실제 처리
- **대화 기록** — `새 대화`를 누르면 지금 대화가 기록에 보관되고, 드로어의 “대화 기록”에서 다시 엽니다.
- **업무 현황** — 8단계 상태, 진행률·실행 기록·결과물·오류, 긴급 중지·승인·재시도
- **연결** — Google OAuth 실제 연동
  - Gmail 최근 메일 조회(읽기 전용) + AI 요약
  - Google 캘린더 오늘/이번 주 조회 · 앱 일정 등록 · 새 일정 등록
  - 쇼츠 영상 YouTube 업로드(제목·설명·공개상태, resumable)
  - Blogger 블로그 글 발행
  - GitHub Actions 예약 실행 템플릿 안내
- **설정** — AI 제공자 선택과 키 관리, 프로젝트별 지침, 장기 기억, 동작 설정, JSON 백업
- **쇼츠 스튜디오** — 이미지 여러 장 → 9:16 세로 영상(.mp4/.webm) 실제 인코딩, 후킹 제목·자막, 배경음, 미리보기·다운로드
- **내 AI 성향 진단** — 8문항 → 점수(/100)·유형·6개 지표, 부족한 지표의 성장 미션을 업무로 등록, 결과 카드 PNG

## 설치

```bash
git clone https://github.com/g898598-cyber/choroki-assistant.git
cd choroki-assistant
python3 -m http.server 8080
# http://localhost:8080
```

GitHub Pages에 올리면 휴대폰에서 ‘홈 화면에 추가’로 앱처럼 설치할 수 있습니다.

## AI 연결 (선택)

| 제공자 | 키 발급 | 비용 |
|---|---|---|
| Gemini (추천) | https://aistudio.google.com/apikey | 무료 등급 한도 내 0원 |
| ChatGPT | https://platform.openai.com/api-keys | 사용한 만큼 과금 (Plus 구독과 별도) |
| Claude | https://console.anthropic.com/settings/keys | 사용한 만큼 과금 |

앱 → 설정 → AI 연결에서 제공자를 고르고 키를 저장한 뒤 **연결 테스트**로 확인합니다.
키는 브라우저 `localStorage`에만 저장되며, 저장소나 내보내기 파일에는 포함되지 않습니다.

## Google 연동 (선택)

1. Google Cloud 콘솔에서 프로젝트 생성 (무료)
2. Gmail API · Google Calendar API · YouTube Data API v3 · Blogger API v3 사용 설정
3. OAuth 동의 화면 구성, 본인 계정을 테스트 사용자로 추가
4. OAuth 클라이언트 ID(웹 애플리케이션) 생성, 승인된 JavaScript 원본에 `https://g898598-cyber.github.io` 추가
5. 앱 → 연결 → 클라이언트 ID 저장 → **Google로 연결**

액세스 토큰은 탭의 sessionStorage에만 보관되고 약 1시간 뒤 만료됩니다.

## 쇼츠 스튜디오

- 1080×1920 또는 720×1280, 장당 길이·줌 모션·브랜드 표시 설정
- 소리가 없으면 **.mp4(H.264)**, 배경음이 있으면 **.webm(VP9+Opus)** — Chrome에 AAC 인코더가 없어 생기는 한계이며 화면에 안내합니다.
- 브라우저 읽어주기(TTS) 소리는 파일에 담기지 않습니다. 나레이션은 녹음 파일을 배경음으로 올려 주세요.

## 예약 실행 (GitHub Actions, 무료)

브라우저 앱은 닫혀 있으면 실행되지 않습니다. 정해진 시각 실행은 GitHub Actions로 대신합니다.

```bash
mkdir -p .github/workflows
cp docs/github-actions-template.yml .github/workflows/choroki-schedule.yml
cp docs/github-actions-digest.mjs   .github/choroki-digest.mjs
```

저장소 Settings → Secrets and variables → Actions 에 `CHOROKI_MAIL_USER`, `CHOROKI_MAIL_APP_PASSWORD`, `CHOROKI_MAIL_TO`를 넣고 cron 시간을 바꿉니다.

## 데이터

모든 데이터는 사용자의 브라우저에만 저장됩니다. 다른 기기와 자동 동기화되지 않으므로
설정 → JSON 내보내기로 백업하세요.

## 하지 않는 일

- 메일 **발송**, 결제, 예약 대행 — 구현하지 않았습니다.
- 네이버 메일 직접 접속(IMAP) — 브라우저에서 불가, Gmail 전달로 우회합니다.
- 성향 진단 결과를 사람 평가에 쓰는 것 — 참고용이며 채용·평가 도구가 아닙니다.
