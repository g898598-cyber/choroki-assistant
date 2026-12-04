// Deploy only after merchant onboarding and sandbox tests. No secret in browser.
const cors={'Access-Control-Allow-Origin':'https://g898598-cyber.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),secret=Deno.env.get('TOSS_SECRET_KEY');
 if(!base||!service||!secret||Deno.env.get('CHOROKI_PAYMENT_ENABLED')!=='true')return reply({error:'결제 서비스 준비 중'},503);
 try{
 const auth=req.headers.get('authorization')||'';
 const who=await fetch(base+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}});
 if(!who.ok)return reply({error:'로그인 필요'},401);
 const user=await who.json();
 if(!user.email_confirmed_at)return reply({error:'이메일 인증 필요'},403);
 const p=await req.json();
 if(typeof p.orderId!=='string'||!/^[0-9a-f-]{36}$/i.test(p.orderId)||typeof p.paymentKey!=='string'||p.paymentKey.length<1||p.paymentKey.length>200||!Number.isInteger(p.amount))return reply({error:'잘못된 결제 요청'},400);
 const h={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const qs=new URLSearchParams({id:'eq.'+p.orderId,user_id:'eq.'+user.id,select:'id,amount_krw,status,payment_ref,credits'});
 const r=await fetch(base+'/rest/v1/choroki_orders?'+qs,{headers:h});
 if(!r.ok)throw Error('order lookup');
 const o=(await r.json())[0];
 if(!o||o.amount_krw!==p.amount)return reply({error:'주문 또는 금액 불일치'},400);
 if(o.status==='paid')return o.payment_ref===p.paymentKey?reply({ok:true,credits:o.credits}):reply({error:'이미 승인된 주문'},409);
 if(o.status!=='pending')return reply({error:'주문 상태를 확인하세요'},409);
 const th={Authorization:'Basic '+btoa(secret+':'),'Content-Type':'application/json'};
 const validate=(x:any)=>x?.status==='DONE'&&x.paymentKey===p.paymentKey&&x.orderId===o.id&&x.totalAmount===o.amount_krw;
 // On retry, reconcile an already-approved payment rather than charging again.
 const existing=await fetch('https://api.tosspayments.com/v1/payments/'+encodeURIComponent(p.paymentKey),{headers:th});
 let payment=existing.ok?await existing.json():null;
 if(!validate(payment)){
 const approval=await fetch('https://api.tosspayments.com/v1/payments/confirm',{method:'POST',headers:{...th,'Idempotency-Key':o.id},body:JSON.stringify({paymentKey:p.paymentKey,orderId:o.id,amount:o.amount_krw})});
 payment=await approval.json();
 if(!approval.ok){
 const check=await fetch('https://api.tosspayments.com/v1/payments/'+encodeURIComponent(p.paymentKey),{headers:th});
 if(check.ok)payment=await check.json();
 }
 }
 if(!validate(payment))return reply({error:'결제 승인 확인 실패. 중복 결제하지 말고 주문 상태를 확인하세요.'},409);
 const grant=await fetch(base+'/rest/v1/rpc/choroki_confirm_payment',{method:'POST',headers:h,body:JSON.stringify({p_order:o.id,p_amount:o.amount_krw,p_ref:p.paymentKey})});
 if(!grant.ok||await grant.json()!==true)return reply({error:'결제는 승인되었으나 잔액 반영 확인이 필요합니다. 재결제하지 마세요.'},502);
 return reply({ok:true,credits:o.credits});
 }catch{return reply({error:'결제 상태를 확인할 수 없습니다. 재결제하지 마세요.'},502)}
});