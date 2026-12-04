/* CHOROKI v3.3 wallet. Owner sets public project URL/key only after server deployment.
 * Never put service role, payment secret or AI provider keys here. */
(function(){
'use strict';
const cfg=Object.freeze({url:'',publicKey:'',tossClientKey:''}); // https://PROJECT.supabase.co, publishable/anon key
const enabled=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url)&&!!cfg.publicKey;
const S=window.ChorokiStore, $=id=>document.getElementById(id);
const key='choroki.demo.credit.v1', authKey='choroki.credit.auth.v1';
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const read=(s,k)=>{try{return JSON.parse(s.getItem(k)||'null')}catch{return null}};
const save=(s,k,v)=>{s.setItem(k,JSON.stringify(v))};
function local(){
 const old=read(localStorage,key);
 if(old?.day===day()&&Number.isInteger(old.free)&&old.free>=0&&old.free<=30)return old;
 const fresh={day:day(),free:30};save(localStorage,key,fresh);return fresh;
}
let session=enabled?read(sessionStorage,authKey):null,wallet=null;
const callback=new URLSearchParams(location.search);
const incoming=callback.get('ref');
if(callback.get('checkout')==='success'&&callback.get('paymentKey')&&callback.get('orderId'))save(sessionStorage,'choroki.pending.payment',{paymentKey:callback.get('paymentKey'),orderId:callback.get('orderId'),amount:Number(callback.get('amount'))});
if(incoming&&/^[0-9a-f-]{36}$/i.test(incoming))try{localStorage.setItem('choroki.pending.ref',incoming)}catch{}
function authOK(){return enabled&&!!session?.access_token}
function status(t){const el=$('credit-status');if(el)el.textContent=t}
function paint(){
 const w=wallet&&authOK()?wallet:{...local(),bonus:0,paid:0};
 const total=w.free+w.bonus+w.paid;
 if($('credit-home'))$('credit-home').textContent=(authOK()?'크레딧 ':'체험 크레딧 ')+total;
 if($('credit-total'))$('credit-total').textContent=total+' C';
 if($('credit-breakdown'))$('credit-breakdown').textContent='매일 무료 '+w.free+' · 초대 '+w.bonus+' · 구매 '+w.paid;
 if($('credit-shop-title'))$('credit-shop-title').textContent=cfg.tossClientKey?'크레딧 충전 상품':'크레딧 충전 상품 · 출시 예정';
 if($('credit-mode'))$('credit-mode').textContent=authOK()?'회원 지갑 · 서버 잔액':enabled?'로그인 전 · 기기별 체험':'기기별 체험 · 유료 지갑 서버 준비 중';
 if($('credit-account'))$('credit-account').hidden=!enabled;
 if($('credit-login'))$('credit-login').hidden=authOK();
 if($('credit-logout'))$('credit-logout').hidden=!authOK();
 if($('credit-invite'))$('credit-invite').disabled=!authOK()||!wallet;
 document.querySelectorAll('[data-pack]').forEach(b=>b.disabled=!authOK());
}
async function request(path,body,token){
 const res=await fetch(cfg.url+path,{method:'POST',headers:{apikey:cfg.publicKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(data.error_description||data.message||data.msg||data.error||'요청 실패 '+res.status);
 return data;
}
async function token(){
 if(!authOK())throw Error('회원 로그인이 필요합니다.');
 if(session.expires_at&&session.expires_at<Date.now()/1000+60){
   session=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
   save(sessionStorage,authKey,session);
 }
 return session.access_token;
}
async function rpc(name,p={}){return request('/rest/v1/rpc/'+name,p,await token())}
async function refresh(){
 if(authOK()){
   wallet=await rpc('choroki_balance');
   const ref=localStorage.getItem('choroki.pending.ref');
   if(ref){const ok=await rpc('choroki_redeem_invite',{p_code:ref});localStorage.removeItem('choroki.pending.ref');status(ok?'친구 초대 보상이 지급되었습니다.':'초대 보상 조건에 해당하지 않습니다.');}
 }
 paint();
}
async function finishPayment(){
 const p=read(sessionStorage,'choroki.pending.payment');if(!p)return;
 if(!authOK()){status('결제 확인을 위해 같은 계정으로 로그인하세요. 다시 결제하지 마세요.');return}
 const r=await request('/functions/v1/choroki-payment',p,await token());if(!r.ok)throw Error('결제 확인 실패');
 sessionStorage.removeItem('choroki.pending.payment');await refresh();status('결제 승인 및 '+r.credits+' C 충전 완료.');
}
async function loadToss(){if(window.TossPayments)return;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://js.tosspayments.com/v2/standard';s.onload=resolve;s.onerror=()=>reject(Error('결제 SDK 연결 실패'));document.head.append(s)});}
async function ui(button,fn){button.disabled=true;try{await fn()}catch(e){status(e.message||String(e))}finally{button.disabled=false;paint()}}
async function ask(opts){
 if(authOK()){
   const t=await token();
   try{return await request('/functions/v1/choroki-chat',{text:opts.text},t)}finally{refresh().catch(e=>status(e.message))}
 }
 // BYOK trial only. This local balance is not a real financial wallet.
 const execute=async()=>{
  const w=local();if(w.free<1)throw Error('오늘 체험 크레딧을 모두 사용했습니다. 내일 다시 이용하세요.');
  w.free--;save(localStorage,key,w);paint();
  try{return await window.ChorokiAI.ask(opts)}catch(e){const x=local();if(x.day===w.day){x.free=Math.min(30,x.free+1);save(localStorage,key,x)}paint();throw e}
 };
 return navigator.locks?.request?navigator.locks.request('choroki-credit-demo',execute):execute();
}
function init(){
 paint();refresh().then(()=>finishPayment()).catch(e=>status(e.message));
 if(callback.get('checkout')){setTimeout(()=>window.ChorokiUI?.switchView('connect'),0);if(callback.get('checkout')==='fail')status('결제가 취소되었거나 인증에 실패했습니다.');}
 $('credit-refresh').onclick=()=>ui($('credit-refresh'),async()=>{await refresh();if(read(sessionStorage,'choroki.pending.payment'))await finishPayment();else status('잔액을 확인했습니다.')});
 $('credit-share').onclick=()=>ui($('credit-share'),async()=>{
  const url=location.origin+location.pathname;
  if(navigator.share){await navigator.share({title:'초록이 AI 비서',url});status('공유 완료. 일반 공유는 크레딧 지급 대상이 아닙니다.')}
  else{await navigator.clipboard.writeText(url);status('앱 주소 복사 완료. 일반 공유는 크레딧 지급 대상이 아닙니다.')}
 });
 $('credit-invite').onclick=()=>ui($('credit-invite'),async()=>{
  if(!wallet?.invite_code)throw Error('회원 지갑이 필요합니다.');
  const url=location.origin+location.pathname+'?ref='+encodeURIComponent(wallet.invite_code);
  if(navigator.share)await navigator.share({title:'초록이 친구 초대',url});else await navigator.clipboard.writeText(url);
  status('초대 링크 준비 완료. 신규 친구가 가입·이메일 인증 후 로그인하면 보상 조건을 확인합니다.');
 });
 $('credit-login').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);ui(e.submitter||f.querySelector('button'),async()=>{
  const signup=e.submitter?.value==='signup';
  if(!enabled)throw Error('회원 서버 준비 중입니다.');
  const p={email:d.get('email'),password:d.get('password')};
  const r=await request(signup?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+location.pathname):'/auth/v1/token?grant_type=password',p);
  f.elements.password.value='';
  if(!r.access_token){status('이메일 인증 후 로그인해 주세요.');return}
  session=r;save(sessionStorage,authKey,session);await refresh();if(read(sessionStorage,'choroki.pending.payment'))await finishPayment();else status('로그인 완료.');
 })};
 $('credit-logout').onclick=()=>{session=null;wallet=null;sessionStorage.removeItem(authKey);paint();status('이 기기에서 로그아웃했습니다.')};
 document.querySelectorAll('[data-pack]').forEach(b=>b.onclick=()=>ui(b,async()=>{
  const o=await rpc('choroki_new_order',{p_pack:b.dataset.pack});
  if(!cfg.tossClientKey){status('구매 요청 번호: '+o.id+'\n'+o.amount_krw.toLocaleString()+'원 / '+o.credits+' C\n결제 연동 전입니다. 돈을 보내지 마세요. 결제 확인 전 크레딧은 지급되지 않습니다.');return}
  if(read(sessionStorage,'choroki.pending.payment'))throw Error('확인 중인 결제가 있습니다. 잔액 확인 버튼을 먼저 누르세요.');
  if(!confirm(o.credits+' C · '+o.amount_krw.toLocaleString()+'원 결제창을 열까요?'))return;
  if(!wallet?.invite_code)await refresh();
  await loadToss();
  const payment=window.TossPayments(cfg.tossClientKey).payment({customerKey:wallet.invite_code});
  const base=location.origin+location.pathname;
  await payment.requestPayment({method:'CARD',amount:{currency:'KRW',value:o.amount_krw},orderId:o.id,orderName:'초록이 크레딧 '+o.credits+' C',successUrl:base+'?checkout=success',failUrl:base+'?checkout=fail'});

 }));
 window.addEventListener('focus',()=>refresh().catch(()=>{}));
 window.addEventListener('storage',e=>{if(e.key===key)paint()});
 setInterval(()=>{if(!authOK())paint()},60000);
}
async function image(opts){
 if(!authOK())throw Error('이미지 AI 서버 미연결. 크레딧 차감 없음.');
 const t=await token();
 try{return await request('/functions/v1/choroki-chat',{text:opts.text,kind:'image'},t)}finally{refresh().catch(e=>status(e.message))}
}
window.ChorokiCredits={ask,image,hasHosted:authOK,refresh};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();