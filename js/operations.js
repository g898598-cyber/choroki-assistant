(function(){
'use strict';
const G=window.ChorokiGoogle,$=id=>document.getElementById(id);
const say=t=>$('exec-out').textContent=t;
async function api(method,url,body){
 if(!G.isConnected())throw Error('Google을 먼저 연결하고 새 권한을 허용하세요.');
 const r=await fetch(url,{method,headers:{Authorization:'Bearer '+G.token(),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error((data.error?.message||'Google API 오류 '+r.status)+(r.status===403?' · 새 권한 및 API 활성화 확인':''));
 return data;
}
const bytes=s=>new TextEncoder().encode(s);
function b64(s){let out='';const a=bytes(s);for(let i=0;i<a.length;i+=8192)out+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(out)}
const safeSubject=s=>'=?UTF-8?B?'+b64(s)+'?=';
async function run(b,fn){b.disabled=true;try{await fn()}catch(e){say('실패: '+e.message)}finally{b.disabled=false}}
function init(){
 $('exec-send').onclick=()=>{
 const f=$('desk-compose'),d=new FormData(f),to=String(d.get('to')),subject=String(d.get('subject')),body=String(d.get('body'));
 if(!f.reportValidity()||/[\r\n]/.test(to+subject)||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to))return say('받는 사람과 제목을 확인하세요.');
 if(!confirm('받는 사람: '+to+'\n제목: '+subject+'\n실제로 메일을 발송할까요?'))return;
 run($('exec-send'),async()=>{const mime='To: '+to+'\r\nSubject: '+safeSubject(subject)+'\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+b64(body).match(/.{1,76}/g).join('\r\n');const raw=b64(mime).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');const r=await api('POST','https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{raw});say('Gmail 발송 완료 · ID '+r.id)});
 };
 $('exec-drive-search').onclick=()=>run($('exec-drive-search'),async()=>{
 const term=$('exec-drive-query').value.trim().replace(/\\/g,'\\\\').replace(/'/g,"\\'");
 const p=new URLSearchParams({q:"trashed = false"+(term?" and name contains '"+term+"'":""),fields:'files(id,name,webViewLink,mimeType),nextPageToken',pageSize:'30',orderBy:'modifiedTime desc'});
 const data=await api('GET','https://www.googleapis.com/drive/v3/files?'+p);
 const list=$('exec-files');list.replaceChildren();
 (data.files||[]).forEach(f=>{const div=document.createElement('div');if(f.webViewLink&&/^https:\/\/(?:docs|drive)\.google\.com\//.test(f.webViewLink)){const a=document.createElement('a');a.textContent=f.name;a.href=f.webViewLink;a.target='_blank';a.rel='noopener noreferrer';div.append(a)}else div.textContent=f.name;list.append(div)});
 say('Drive 검색 결과 '+(data.files||[]).length+'건'+(data.nextPageToken?' (최근 30건 표시)':''));
 });
 $('exec-create').onsubmit=e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f),title=String(d.get('title')).trim(),body=String(d.get('body')),isDoc=d.get('kind')==='doc';if(!title)return;
 if(!confirm('Google Drive에 '+title+' 파일을 만들까요?'))return;
 run(f.querySelector('button'),async()=>{
 const file=await api('POST','https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',{name:title,mimeType:isDoc?'application/vnd.google-apps.document':'application/vnd.google-apps.spreadsheet'});
 say('파일 생성 완료: '+file.name+' · ID '+file.id);
 try{
 if(body){if(isDoc)await api('POST','https://docs.googleapis.com/v1/documents/'+encodeURIComponent(file.id)+':batchUpdate',{requests:[{insertText:{location:{index:1},text:body}}]});
 else await api('PUT','https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(file.id)+'/values/A1?valueInputOption=RAW',{values:body.split(/\r?\n/).map(l=>l.split('\t'))});}
 }catch(e){say('파일은 생성했지만 본문 입력 실패: '+e.message+' · ID '+file.id);return}
 say('Google 파일 저장 완료: '+file.name+' · ID '+file.id);
 const list=$('exec-files');const a=document.createElement('a');a.href=(isDoc?'https://docs.google.com/document/d/':'https://docs.google.com/spreadsheets/d/')+encodeURIComponent(file.id)+'/edit';a.target='_blank';a.rel='noopener noreferrer';a.textContent='생성한 파일 열기: '+file.name;list.prepend(a);
 });
 };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();