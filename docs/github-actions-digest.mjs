// ============================================================
// 초록이에이전트 CHOROKI AGENT — 예약 실행용 메일 스크립트
// docs/github-actions-template.yml 과 함께 .github/ 로 복사해 쓰세요.
//   cp docs/github-actions-template.yml .github/workflows/choroki-schedule.yml
//   cp docs/github-actions-digest.mjs   .github/choroki-digest.mjs
// 필요한 시크릿: CHOROKI_MAIL_USER, CHOROKI_MAIL_APP_PASSWORD, CHOROKI_MAIL_TO
// ============================================================
import fs from 'node:fs';
import nodemailer from 'nodemailer';

const user = process.env.CHOROKI_MAIL_USER;
const pass = (process.env.CHOROKI_MAIL_APP_PASSWORD || '').replace(/\s+/g, '');
const to = process.env.CHOROKI_MAIL_TO;

if (!user || !pass || !to) {
  console.error('시크릿이 없습니다: CHOROKI_MAIL_USER / CHOROKI_MAIL_APP_PASSWORD / CHOROKI_MAIL_TO');
  process.exit(1);
}

const now = new Date();
const kst = new Date(now.getTime() + 9 * 3600 * 1000);
const pad = (n) => String(n).padStart(2, '0');
const dayLabel = `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`;
const week = ['일', '월', '화', '수', '목', '금', '토'][kst.getUTCDay()];

// 저장소에 data/plan.json 이 있으면 오늘 할 일을 함께 보냅니다.
let items = [];
try {
  const plan = JSON.parse(fs.readFileSync('data/plan.json', 'utf8'));
  items = (plan.items || []).filter((it) => !it.date || it.date === dayLabel);
} catch {
  // 파일이 없으면 기본 문구만 보냅니다.
}

const lines = [
  `${dayLabel} (${week}) 아침 브리핑입니다.`,
  '',
  items.length
    ? items.map((it, i) => `${i + 1}. ${it.time ? it.time + ' ' : ''}${it.title}`).join('\n')
    : '오늘 예약된 항목이 없습니다. 초록이에이전트에서 업무를 확인해 보세요.',
  '',
  '— 초록이에이전트 CHOROKI AGENT (GitHub Actions 예약 실행)'
];

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user, pass }
});

await transporter.sendMail({
  from: `"초록이에이전트" <${user}>`,
  to,
  subject: `[초록이에이전트] ${dayLabel} 아침 브리핑`,
  text: lines.join('\n')
});

console.log(`보냄: ${to} · ${dayLabel}`);
