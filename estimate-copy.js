/* 見積内容だけを使う新規工事。登録前のコピーはメモリ内だけで保持する。 */
(function(root){'use strict';
const model=typeof module==='object'?require('./estimate-store'):root.estimateStore;
function copyRows(rows){model.validate(rows);return rows.map(row=>Object.fromEntries(model.fields.map(key=>[key,key==='vendor'?'':row[key]])));}
function newJob(rows,name,id,userId,taxRate=10){
 if(!String(name||'').trim())throw Error('工事名を入力してください。');
 const copied=copyRows(rows),totals=model.totals(copied);
 return{id,name:name.trim(),createdByUserId:userId,createdAt:new Date().toISOString(),category:'元請',taxRate,client:'',honorific:'様',address:'',phone:'',start:'',end:'',ordered:'',completed:'',posted:'',actualStart:'',actualEnd:'',lost:false,contract:totals.quote,budget:totals.cost,income:[],history:[],guestEditorIds:[],estimate:{version:1,jobId:id,rows:copied,savedAt:new Date().toISOString()}};
}
function mount({button,getRows,sourceId,sourceName,isBlocked}){
 let draft=null,screen=null,busy=false,uncertain=false;
 const baseUrl=new URL(location.href);baseUrl.searchParams.delete('copy');
 function discard(){draft=null;if(screen){screen.querySelector('form').reset();screen.remove();screen=null;}document.body.classList.remove('copy-registration');}
 function expired(){discard();show(null);}
 function show(rows){
  draft=rows;document.body.classList.add('copy-registration');screen=document.createElement('main');screen.className='estimate-copy-screen';
  screen.innerHTML='<h1>工事登録</h1><p id="copy-source"></p><p>見積の明細を引き継ぎます。取引先はすべて空欄になります。</p><form><label for="copy-job-name">工事名</label><input id="copy-job-name" name="name" required autocomplete="off"><p class="copy-error" role="status" aria-live="polite"></p><div class="copy-actions"><a id="copy-cancel">戻る</a><button type="submit">工事登録</button></div></form><p class="copy-note">登録せずにこの画面を離れると、コピー内容は破棄されます。</p>';
  document.body.append(screen);screen.querySelector('#copy-source').textContent='コピー元：'+sourceName;
  screen.querySelector('#copy-cancel').href=baseUrl.href;
  screen.querySelector('#copy-cancel').onclick=event=>{if(busy)return;event.preventDefault();history.replaceState(null,'',baseUrl);discard();button.focus();};
  const form=screen.querySelector('form'),message=screen.querySelector('.copy-error'),submit=form.querySelector('button'),input=form.querySelector('input');
  if(!draft){input.disabled=true;submit.disabled=true;message.textContent='コピー内容は破棄されました。元の見積からやり直してください。';}
  form.onsubmit=async event=>{
   event.preventDefault();if(busy||uncertain||!draft)return;const name=input.value.trim();if(!name){message.textContent='工事名を入力してください。';input.focus();return;}
   if(!root.appAccess.can('jobs',true)){message.textContent='工事を登録する権限がありません。';return;}
   busy=true;submit.disabled=true;submit.textContent='登録中…';message.textContent='';
   try{
    let id;
    if(root.cloudRuntime){
     const saved=await root.cloudRuntime.createFromEstimate(name,draft);id=saved.id;
    }else{
     const key='construction_demo_v02',raw=root.appStorage.getItem(key),db=JSON.parse(raw),source=db.jobs.find(j=>j.id===sourceId);
     if(!source||!root.appAccess.jobRead(source))throw Error('コピー元の工事を開く権限がありません。');
     const year=new Date().getFullYear().toString(),seq=Math.max(0,...db.jobs.filter(j=>j.id.startsWith(year)&&j.id.endsWith('-01')).map(j=>Number(j.id.slice(4,8))||0))+1;
     if(seq>9999)throw Error('工事番号の上限です。');id=year+String(seq).padStart(4,'0')+'-01';
     const job=newJob(draft,name,id,root.appAccess.user().id,db.standardTaxRate??10);
     if(root.appStorage.getItem(key)!==raw)throw Error('別の画面で工事が更新されています。やり直してください。');
     root.appStorage.setItem(key,JSON.stringify({...db,jobs:[job,...db.jobs]}));
    }
    draft=null;location.href=root.jobHrefFor('construction.html?id='+encodeURIComponent(id));
   }catch(e){
    uncertain=!!root.cloudRuntime?.copyRegistrationUncertain;
    message.textContent=e.message;
    submit.disabled=uncertain;submit.textContent='工事登録';
   }finally{busy=false;}
  };
  window.scrollTo(0,0);if(draft)input.focus();
 }
 button.hidden=!sourceId;button.disabled=!!isBlocked();
 button.addEventListener('click',()=>{
  if(isBlocked())return;
  if(!root.appAccess.can('jobs',true)){root.appAccess.notify?.('工事を登録する権限がありません。');return;}
  try{const rows=copyRows(getRows());discard();uncertain=false;const url=new URL(baseUrl);url.searchParams.set('copy','new');history.pushState(null,'',url);show(rows);}catch(e){document.getElementById('status').textContent=e.message;}
 });
 window.addEventListener('popstate',()=>{discard();if(new URL(location.href).searchParams.get('copy')==='new')show(null);});
 window.addEventListener('pagehide',()=>{discard();});
 window.addEventListener('pageshow',event=>{if(event.persisted&&new URL(location.href).searchParams.get('copy')==='new')expired();});
 if(new URL(location.href).searchParams.get('copy')==='new')show(null);
}
const api={copyRows,newJob,mount};if(typeof module==='object'&&module.exports)module.exports=api;else root.estimateCopy=api;
})(typeof window==='object'?window:globalThis);
