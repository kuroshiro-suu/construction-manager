/* 画面別の読込。軽量な参照値は工事保存へ渡さず、同じ読込内の重複だけまとめる。 */
(function(root){'use strict';
const jobFields=['id','name','client','start','end','ordered','completed','posted','lost','contract','taxRate','income','settlementAdjustments','settlementCancellations','createdAt','createdByUserId','guestEditorIds'];
const accessFields=['id','ordered','lost','createdByUserId','guestEditorIds'];
function plan(page){
 const plans={
  'home.html':{jobs:'none',resources:[]},'ai-guide.html':{jobs:'none',resources:[]},
  'index.html':{jobs:'summary',resources:['settings']},
  'settings.html':{jobs:'none',resources:['settings']},
  'vendors.html':{jobs:'none',resources:['vendors']},'vendor-list.html':{jobs:'none',resources:['vendors']},
  'units.html':{jobs:'none',resources:['units']},'business.html':{jobs:'none',resources:['business']},
  'expenses.html':{jobs:'none',resources:['business','expenses'],briefBusiness:true},
  'income-list.html':{jobs:'finance',resources:['business','expenses'],briefBusiness:true},
  'payment-list.html':{jobs:'finance',resources:['business'],briefBusiness:true},
  'cashbook.html':{jobs:'summary',resources:['business','settings','expenses'],briefBusiness:true},
  'construction.html':{resources:['settings']},'cash.html':{resources:['settings']},
  'estimate.html':{resources:['settings','vendors','units']},
  'documents.html':{resources:[]},'report.html':{resources:['business']},
  'settlement.html':{resources:[]}
 };
 const value=plans[page];if(!value)throw Error('画面の読み込み設定を確認してください。');return structuredClone(value);
}
function fields(mode){if(!['summary','finance'].includes(mode))throw Error('一覧の参照形式を確認してください。');return [...jobFields,...(mode==='finance'?['estimate']:[])];}
function selection(mode){return ['id','job_no','revision','payments:data->payments',...fields(mode).map(k=>'j_'+k+':data->job->'+k)].join(',');}
function restore(row,mode){const job={};for(const k of fields(mode))if(row['j_'+k]!==null&&row['j_'+k]!==undefined)job[k]=row['j_'+k];if(!row.id||job.id!==row.id||!Array.isArray(row.payments))throw Error('一覧の工事情報を確認できません。');return{id:row.id,job_no:row.job_no,revision:row.revision,data:{job,payments:row.payments}};}
function revisionSelection(){return ['id','company_id','revision',...accessFields.map(k=>'j_'+k+':data->job->'+k)].join(',');}
function restoreRevision(row){if(!row)return null;const job={};for(const k of accessFields)if(row['j_'+k]!==null&&row['j_'+k]!==undefined)job[k]=row['j_'+k];if(!row.id||job.id!==row.id||!row.company_id||!Number.isSafeInteger(row.revision)||row.revision<1)throw Error('工事の更新番号を確認できません。');return{id:row.id,company_id:row.company_id,revision:row.revision,data:{job}};}
function reader(api,company){
 // 古い保存先との互換性のため、画面をまたぐ保存済みコピーは使わない。
 // 同じ読込処理内の重複だけをまとめ、画面を開くたびにクラウドから取得する。
 const pending=new Map();
 return async function(kind,brief=false){
  const mode=brief&&kind==='business'?'brief':'full',key=JSON.stringify([kind,mode]);
  if(!pending.has(key))pending.set(key,Promise.resolve().then(()=>api.resource(company,kind,mode)).catch(e=>{pending.delete(key);throw e;}));
  return structuredClone(await pending.get(key));
 };
}
// 履歴中の印影は工事内の参照だけを持つ。保存時・再表示時に当時の画像と照合する。
async function sealRef(value){
 if(typeof value!=='string'||!value.startsWith('data:image/png;base64,'))throw Error('保存時の印影を読み込めません。');
 const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return 'yui37:s'+Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
async function sameJobData(expected,actual,stable){
 const copy=structuredClone(expected);
 const list=copy.job?.history||[];
 for(let i=0;i<list.length;i++){
  const b=list[i]?.snapshot?.business,ref=actual?.job?.history?.[i]?.snapshot?.business?.sealData;
  if(typeof ref==='string'&&ref.startsWith('yui37:')&&b?.sealData!==ref){
   if(!b||typeof b.sealData!=='string'||!b.sealData.startsWith('data:image/png;base64,')||await sealRef(b.sealData)!==ref)return false;
   b.sealData=ref;
  }
 }
 return stable(copy)===stable(actual);
}
async function resolveSeal(ref,fetchSeal){
 if(!/^yui37:s[0-9a-f]{64}$/.test(ref))throw Error('印影の参照情報を確認できません。');
 const img=await fetchSeal(ref.slice(6));
 if(await sealRef(img)!==ref)throw Error('保存時の印影と一致しないため、印刷を停止しました。');
 return img;
}
function transient(error){
 return ['57014','PGRST003','08006'].includes(error?.code)||[502,503,504].includes(error?.status)||
  /timeout|timed out|failed to fetch|network(error| request)|load failed|タイムアウト|ネットワーク/i.test(error?.message||'');
}
async function retryRead(read){
 try{return await read();}catch(e){if(!transient(e))throw e;return read();}
}
// 更新は自動再送しない。応答が途切れた時だけ同じ会社・同じ対象を再取得する。
async function confirmSave({write,read,before,expected,data,valid,stable,equivalent}){
 const committed=row=>valid(row)&&Number.isSafeInteger(row.revision)&&
   (expected===0?row.revision>0:row.revision===expected+1)&&(stable(row.data)===stable(data)||!!equivalent&&equivalent(data,row.data,stable));
 let row;
 try{const result=await write();row=Array.isArray(result)?result[0]:result;}
 catch(error){
  if(!transient(error))throw error;
  const uncertain=Error('保存結果を確認できません。入力を控え、画面を開き直して保存状況を確認してください。');
  try{row=await read();}catch{throw uncertain;}
  if(await committed(row))return row;
  if((expected===0&&row===null)||(valid(row)&&row.revision===expected&&stable(row.data)===stable(before))){
   const retry=Error((error.code==='57014'||/statement timeout/i.test(error.message)?'データベースの保存処理が時間切れになりました（57014）。':'通信が途切れました。')+'保存先に変更がないことを確認しました。もう一度保存してください。');
   retry.safeToRetry=true;throw retry;
  }
  throw uncertain;
 }
 if(!await committed(row))throw Error('サーバーの保存結果を確認できません。入力を控えて開き直してください。');
 return row;
}
const api={sealRef,sameJobData,resolveSeal,transient,retryRead,confirmSave,plan,fields,selection,restore,revisionSelection,restoreRevision,reader};if(typeof module==='object'&&module.exports)module.exports=api;else root.cloudReadModel=api;
})(typeof window==='object'?window:globalThis);
