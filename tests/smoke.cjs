const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.APP_URL || 'http://127.0.0.1:8769/';
async function main() {
 const browser = await chromium.launch({ executablePath:process.env.CHROME_BIN || undefined, args:['--no-sandbox'] });
 try {
  const opts = { viewport:{width:360,height:800}, isMobile:true, hasTouch:true, timezoneId:'Asia/Seoul', serviceWorkers:'block' };
  const page = await browser.newPage(opts);
  page.setDefaultTimeout(6500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-08T00:10:00Z')});
  await page.goto(base);
  await page.waitForFunction(()=>!!window.ChorokiUI);
  await page.getByRole('button',{name:'오늘 일정 보기',exact:true}).tap();
  await page.locator('.msg.assistant').last().getByText('구글 달력이 연결되지 않았어요.',{exact:false}).waitFor();
  await page.locator('.msg.assistant').last().getByText('이 앱에 저장된 오늘 일정이 없어요.',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'구글 달력 연결 열어줘',exact:true}).count(),1);
  const send = async q=>{
   await page.locator('#chatInput').fill(q);
   await page.getByRole('button',{name:'보내기',exact:true}).tap();
   return page.locator('.msg.assistant').last();
  };
  await (await send('내일 오후 네시 삼십분 병원 일정 추가')).getByText('2026-12-09 16:30 · 병원',{exact:false}).waitFor();
  await (await send('내일 오후 네시 삼십분 병원 일정 추가')).getByText('이미 있어요',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>ChorokiStore.state.events.length),1);
  await (await send('내일 3시 병원 일정 추가')).getByText('오전인지 오후인지',{exact:false}).waitFor();
  await (await send('구글 달력에 오늘부터 화목마다 오후 네시 삼십분에 수학 과외라고 알람 울리게 다 넣어줘')).getByText('매주 화·목요일 · 시작할 때 알림',{exact:false}).waitFor();
  await (await send('색은 빨간색으로 넣어줘, 중요해.')).getByText('빨간색',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'구글 달력에 저장',exact:true}).count(),1);
  await page.getByRole('button',{name:'구글 달력에 저장',exact:true}).tap();
  await page.getByText('연결되지 않아 저장하지 않았어요',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>ChorokiStore.state.events.length),1);
  const posted = [];
  await page.route('https://www.googleapis.com/calendar/v3/calendars/primary/events', async route=>{
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
    const body = request.postDataJSON();
    posted.push(body);
    await route.fulfill({json:{id:body.id,htmlLink:'https://calendar.google.com/calendar/event?eid=test',summary:body.summary},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.evaluate(()=>sessionStorage.setItem('choroki.google.token.v1',JSON.stringify({access_token:'test-only',expiresAt:Date.now()+600000})));
  await page.getByRole('button',{name:'구글 달력에 저장',exact:true}).tap();
  await page.getByText('구글 달력에 저장했어요: 수학 과외',{exact:true}).waitFor();
  assert.equal(posted.length,1);
  assert.equal(posted[0].summary,'수학 과외');
  assert.equal(posted[0].colorId,'11');
  assert.deepEqual(posted[0].start,{dateTime:'2026-12-08T16:30:00',timeZone:'Asia/Seoul'});
  assert.deepEqual(posted[0].end,{dateTime:'2026-12-08T17:30:00',timeZone:'Asia/Seoul'});
  assert.deepEqual(posted[0].recurrence,['RRULE:FREQ=WEEKLY;BYDAY=TU,TH']);
  assert.deepEqual(posted[0].reminders,{useDefault:false,overrides:[{method:'popup',minutes:0}]});
  assert.equal(await page.getByRole('button',{name:'구글 달력에 저장',exact:true}).count(),0);
  let calendarScenario='ok';
  let calendarQueries=[];
  await page.route('https://www.googleapis.com/calendar/v3/calendars/primary/events?**', async route=>{
    const req=route.request();
    const url=new URL(req.url());
    const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization','Access-Control-Allow-Methods':'GET,OPTIONS'};
    if (req.method()==='OPTIONS') return route.fulfill({headers:cors});
    assert.equal(req.method(),'GET');
    calendarQueries.push(url.searchParams);
    if (calendarScenario==='error') return route.fulfill({status:500,json:{error:{}},headers:cors});
    if (calendarScenario==='empty') return route.fulfill({json:{items:[]},headers:cors});
    const payload = url.searchParams.has('pageToken') ? {items:[
      {id:'lesson',summary:'수학 과외',start:{dateTime:'2026-12-08T16:30:00+09:00'},end:{dateTime:'2026-12-08T18:30:00+09:00'}},
      {id:'cancelled',status:'cancelled',summary:'취소된 약속',start:{date:'2026-12-08'}}
    ]} : {nextPageToken:'page2',items:[
      {id:'all-day',summary:'종일 업무',start:{date:'2026-12-08'},end:{date:'2026-12-09'}},
      {id:'past',summary:'오전 병원',start:{dateTime:'2026-12-08T08:00:00+09:00'},end:{dateTime:'2026-12-08T08:30:00+09:00'}}
    ]};
    return route.fulfill({json:payload,headers:cors});
  });
  let answer=await send('오늘 일정 보여줘');
  await answer.getByText('16:30~18:30 · 수학 과외',{exact:false}).waitFor();
  assert.equal(await answer.getByText('수학 과외',{exact:false}).count(),1);
  assert.equal(await answer.getByText('08:00~08:30 · 오전 병원',{exact:false}).count(),1);
  assert.equal(await answer.getByText('종일 · 종일 업무',{exact:false}).count(),1);
  assert.equal(await answer.getByText('취소된 약속',{exact:false}).count(),0);
  assert.equal(calendarQueries.length,2);
  assert.equal(calendarQueries[0].get('timeMin'),'2026-12-08T00:00:00+09:00');
  assert.equal(calendarQueries[0].get('timeMax'),'2026-12-09T00:00:00+09:00');
  assert.equal(calendarQueries[0].get('singleEvents'),'true');
  assert.equal(calendarQueries[1].get('pageToken'),'page2');
  calendarScenario='error';
  answer=await send('오늘 일정 보여줘');
  await answer.getByText('구글 달력을 확인하지 못했어요.',{exact:false}).waitFor();
  assert.equal(await answer.getByText('기본 구글 달력에 오늘 일정이 없어요.',{exact:false}).count(),0);
  calendarScenario='empty';
  await answer.getByRole('button',{name:'오늘 일정 다시 확인',exact:true}).tap();
  await page.locator('.msg.assistant').last().getByText('기본 구글 달력에 오늘 일정이 없어요.',{exact:false}).waitFor();
  console.log('Full Korea day, past/recurring/all-day events, pagination, empty vs error, read-only retry passed');

  await (await send('그림 만들어 줘: 밝은 교회')).getByText('생성하지 않았어요',{exact:false}).waitFor();
  const imageRequests=[];
  await page.route('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent',async route=>{
    if(route.request().method()==='OPTIONS') return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'x-goog-api-key,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
    imageRequests.push(route.request().postDataJSON());
    await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV9sAAAAASUVORK5CYII='}}]}}]}});
  });
  await page.evaluate(()=>ChorokiStore.setSetting('geminiKey','test-only'));
  page.once('dialog',d=>d.dismiss());
  await (await send('그림 만들어 줘: 밝은 교회 세로')).getByText('요청하지 않았습니다',{exact:false}).waitFor();
  assert.equal(imageRequests.length,0);
  page.once('dialog',d=>d.accept());
  await (await send('그림 만들어 줘: 밝은 교회 세로')).getByRole('link',{name:'이미지 저장'}).waitFor();
  assert.equal(imageRequests.length,1);
  assert.equal(imageRequests[0].generationConfig.imageConfig.aspectRatio,'9:16');
  await page.reload();
  await page.waitForFunction(()=>!!window.ChorokiUI);
  assert.equal(await page.evaluate(()=>ChorokiStore.state.events.length),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(errors,[]);
  const isolated = await browser.newPage(opts);
  await isolated.goto(base);
  const result=await isolated.evaluate(()=>{
    const source = ChorokiRequests.readCalendar('수학 과외를 구글 캘린더에 매주 화요일과 목요일 오후 4시 30분에 빨간색으로 추가해줘');
    return source;
  });
  assert.equal(result.title,'수학 과외');
  assert.equal(result.recurrence,'RRULE:FREQ=WEEKLY;BYDAY=TU,TH');
  assert.equal(result.red,true);
  console.log('Mobile chat, local save, duplicate guard, recurrence preview, follow-up red, disconnected save and image guidance passed');
  if (process.env.SCREENSHOT) await isolated.screenshot({path:process.env.SCREENSHOT});
 } finally { await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
