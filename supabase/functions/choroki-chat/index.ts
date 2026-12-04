// Supabase Edge Function: choroki-chat. Deploy with JWT verification enabled.
// Required secret: GEMINI_API_KEY; GEMINI_MODEL set to a free-tier eligible model if available.
// Never send a service-role key to the browser.
const cors={'Access-Control-Allow-Origin':'https://g898598-cyber.github.io','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=Deno.env.get('SUPABASE_URL')||'', service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'', key=Deno.env.get('GEMINI_API_KEY')||'', model=Deno.env.get('GEMINI_MODEL')||'gemini-2.5-flash';
 if(!base||!service||!key)return json({error:'AI 서버가 아직 설정되지 않았습니다.'},503);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'로그인 필요'},401);
 const userRes=await fetch(base+'/auth/v1/user',{headers:{apikey:service,Authorization:auth}});
 if(!userRes.ok)return json({error:'로그인 만료'},401);
 const user=await userRes.json();
 if(!user.id||!user.email_confirmed_at)return json({error:'이메일 인증 필요'},403);
 let text:string;
 try{const body=await req.json();text=typeof body.text==='string'?body.text.trim():''}catch{return json({error:'잘못된 요청'},400)}
 if(!text||text.length>4000)return json({error:'1~4,000자로 입력하세요.'},400);
 const id=crypto.randomUUID();
 const rpc=async(name:string,p:object)=>{const res=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(p)});if(!res.ok)throw Error('wallet error');return await res.json()};
 let reserved=false, delivered=false;
 try{
 reserved=await rpc('choroki_reserve',{p_user:user.id,p_id:id});
 if(!reserved)return json({error:'크레딧이 부족합니다. 내일 무료 충전 또는 친구 초대·구매 메뉴를 이용하세요.'},402);
 const ai=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:'너는 초록이 AI 비서다. 한국어로 명료하게 답한다. 실제 실행하지 않은 외부 작업을 완료했다고 말하지 않는다. 민감한 정보를 요구하지 않는다.'}]},contents:[{role:'user',parts:[{text}]}],generationConfig:{maxOutputTokens:1024}}),signal:AbortSignal.timeout(40000)});
 if(!ai.ok)throw Error('AI provider unavailable');
 const result=await ai.json();
 const reply=result.candidates?.[0]?.content?.parts?.map((p:{text?:string})=>p.text||'').join('').trim();
 if(!reply)throw Error('Empty reply');
 await rpc('choroki_finish',{p_user:user.id,p_id:id,p_ok:true});delivered=true;
 return json({reply,tasks:[],events:[],memories:[],provider:'hosted'});
 }catch{
 if(reserved&&!delivered){try{await rpc('choroki_finish',{p_user:user.id,p_id:id,p_ok:false})}catch{/* operator must reconcile stale reservations */}}
 return json({error:'AI 처리 실패. 잔액을 새로고침하고 다시 시도하세요.'},502);
 }
});