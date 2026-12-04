/* Direct image requests, verified binary results, on-device image vault. */
(function(){
'use strict';
const urls=new Map(), pending=new Map();
function isImage(text){
 const t=String(text||'');
 return !/^(업무|작업|할\s*일)\s*(등록|추가|:|：)/.test(t) &&
 !/(쇼츠|숏폼|영상|동영상|대본|프롬프트|설명|캡션|분석|이미지\s*검색)/.test(t) &&
 /(사진|이미지|그림|일러스트|포스터|배경화면|썸네일|로고|그려)/.test(t) &&
 /(만들|생성|제작|그려|디자인|렌더)/.test(t);
}
function openDB(){return new Promise((resolve,reject)=>{
 if(!window.indexedDB)return reject(Error('기기 저장소를 사용할 수 없습니다.'));
 const req=indexedDB.open('choroki-images',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('images');
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
})}
async function dbOp(mode,fn){const db=await openDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('images',mode),r=fn(tx.objectStore('images'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}}
function imageBlob(data){
 if(!data||!/^image\/(png|jpeg|webp)$/.test(data.mimeType)||typeof data.data!=='string'||data.data.length>28000000)throw Error('정상 이미지 파일을 받지 못했습니다.');
 const raw=atob(data.data),b=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i);
 const valid=data.mimeType==='image/png'?b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71:data.mimeType==='image/jpeg'?b[0]===255&&b[1]===216:b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70&&b[8]===87&&b[9]===69&&b[10]===66&&b[11]===80;
 if(!valid)throw Error('이미지 형식이 올바르지 않습니다.');
 return new Blob([b],{type:data.mimeType});
}
async function store(data){
 const blob=imageBlob(data),id=crypto.randomUUID(),url=URL.createObjectURL(blob);
 // Decode actual image before announcing completion.
 try{await new Promise((resolve,reject)=>{const im=new Image();im.onload=resolve;im.onerror=()=>reject(Error('이미지 디코딩 실패'));im.src=url})}catch(e){URL.revokeObjectURL(url);throw e}
 let saved=true;try{await dbOp('readwrite',s=>s.put(blob,id))}catch{saved=false}
 urls.set(id,{url,type:blob.type,saved});return {id,saved};
}
function render(root){
 root.querySelectorAll('[data-image-id]').forEach(async node=>{
 const id=node.dataset.imageId;if(!/^[a-f0-9-]{36}$/i.test(id))return;
 try{
 if(!urls.has(id)){
 if(!pending.has(id))pending.set(id,dbOp('readonly',s=>s.get(id)).then(b=>{if(!b)throw Error('이미지 파일이 없습니다.');const o={url:URL.createObjectURL(b),type:b.type,saved:true};urls.set(id,o);return o}).finally(()=>pending.delete(id)));
 await pending.get(id);
 }
 if(!node.isConnected)return;
 const o=urls.get(id);node.replaceChildren();
 const im=document.createElement('img');im.src=o.url;im.alt='생성된 이미지';im.style.cssText='display:block;width:100%;max-width:540px;border-radius:12px;height:auto';node.append(im);
 const a=document.createElement('a');a.href=o.url;a.download='choroki-'+id.slice(0,8)+'.'+(o.type==='image/jpeg'?'jpg':o.type.split('/')[1]);a.textContent='이미지 저장';a.className='btn btn-ghost';a.style.marginTop='8px';node.append(a);
 }catch{if(node.isConnected)node.textContent='이미지 파일을 이 기기에서 찾을 수 없습니다.'}
 });
}
async function generate(text){
 const C=window.ChorokiCredits;
 if(!C||!C.hasHosted())throw Error('이미지 AI 서버 미연결 · 생성하지 못했습니다. 크레딧 차감 없음.');
 const result=await C.image({text});
 return store(result.image);
}
window.ChorokiImages={isImage,generate,render,imageBlob};
})();