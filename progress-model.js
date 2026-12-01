/* 受注・完工・計上の条件。確定済みの操作は別途拒否する。 */
(function(root){'use strict';const cash=typeof module==='object'?require('./cash-store'):root.cashStore,ledger=typeof module==='object'?require('./cash-ledger'):root.cashLedger;
const money=v=>v!==null&&v!==undefined&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0;

function budgetMatch(db,id){try{const j=cash.jobOf(db,id),e=j.estimate;if(!e||e.jobId!==id||!Array.isArray(e.rows))return {ok:false};const rate=Number(j.taxRate??10);if(!Number.isFinite(rate)||rate<0)return {ok:false};const vendors=new Map();for(const r of e.rows){if(!r||typeof r.cq!=='string'||typeof r.cp!=='string')return {ok:false};if(r.cq===''||r.cp==='')continue;const n=Number(r.cq)*Number(r.cp);if(!Number.isFinite(n))return {ok:false};const key=r.vendor||'';vendors.set(key,(vendors.get(key)||0)+n);}let expected=0;for(const net of vendors.values()){const gross=net+Math.floor(net*rate/100);if(!money(gross))return {ok:false};expected+=gross;}const pays=db.payments.filter(p=>p.job===id);if(!pays.every(p=>money(p.budget)))return {ok:false};const actual=pays.reduce((n,p)=>n+Number(p.budget),0);return {expected,actual,ok:money(expected)&&money(actual)&&Math.abs(expected-actual)<=1};}catch{return {ok:false};}}
function budgetDiagnostic(db,id){
 const result=budgetMatch(db,id),format=n=>Number(n).toLocaleString('ja-JP',{maximumFractionDigits:10})+'円';
 try{
  const job=cash.jobOf(db,id),rows=job.estimate?.rows,pays=db.payments.filter(p=>p.job===id);
  if(!Array.isArray(rows)||job.estimate.jobId!==id)return '保存済みの見積と工事の対応を確認できません。見積エディタを開いて保存内容を確認してください。';
  const invalid=pays.filter(p=>!money(p.budget));
  if(invalid.length)return '実行予算が未設定、または整数でない支払カードがあります：'+invalid.map(p=>p.vendor||'支払先未入力').join('、')+'。';
  if(result.expected===undefined)return '見積の原価・税率から整数の実行予算を計算できません。原価の数量と単価を確認してください。';
  const notes=['照合額：見積 '+format(result.expected)+' ／ 保存済み支払カード '+format(result.actual)+' ／ 差額 '+format(Math.abs(result.expected-result.actual))+'。取引先ごとに消費税を計算し、端数差は1円まで許容します。'];
  const missing=rows.filter(r=>!r.vendor&&r.cq!==''&&r.cp!==''&&Number(r.cq)*Number(r.cp)!==0);
  if(missing.length)notes.push('原価があり、取引先が空欄の明細が'+missing.length+'行あります。');
  const vendors=new Set(rows.map(r=>r.vendor).filter(Boolean));
  const obsolete=pays.filter(p=>!p.manual&&!p.splitFrom&&Number(p.budget)!==0&&!vendors.has(p.vendor));
  if(obsolete.length)notes.push('見積にない取引先の予算が残っています：'+obsolete.map(p=>p.vendor||'支払先未入力').join('、')+'。');
  return notes.join(' ');
 }catch{return '保存済みの見積・支払カードを確認できません。画面を開き直してください。';}
}
function checks(db,id,kind){const opened=cash.open(db,id),j=opened.job,items=[],add=(label,ok,detail)=>items.push({label,ok:!!ok,...(detail?{detail}:{})});
if(kind==='order'){add('工事名が入力されている',String(j.name||'').trim());if(j.category!=='自社'){add('請負金額が確定している',money(j.contract));const total=opened.incomes.reduce((n,r)=>n+Number(r.amount||0),0),net=Number(j.contract),gross=net+Math.floor(net*(j.taxRate??10)/100);add('入金カード合計と請負金額（税込）が一致している',money(j.contract)&&total===gross);const first=opened.incomes[0];add('入金1に請求名・請求金額が入力されている',first&&String(first.name||'').trim()&&money(first.amount));add('いずれかの入金カードに最終金のチェックが入っている',opened.incomes.some(r=>r.completionInvoice));}
}else if(kind==='completion'){add('受注済である',ledger.day(j.ordered));add('実績工期（着工日〜完工日）が入力されている',ledger.day(j.actualStart)&&ledger.day(j.actualEnd)&&j.actualStart<=j.actualEnd);
add('見積エディタの実行予算（税込）合計と、全ての支払カードの実行予算（税込）合計が一致している',budgetMatch(db,id).ok,budgetDiagnostic(db,id));
}else if(kind==='posting'){add('完工済である',ledger.day(j.completed));add('全ての支払いカードに確定支払額が入力されている',opened.payments.every(p=>money(p.amount)));add('全ての支払いカードに支払予定日が入力されている',opened.payments.every(p=>ledger.day(p.due)));const finals=opened.incomes.filter(r=>r.completionInvoice);add('最終金の入金カードに請求名・入金額・入金方法・請求日・入金期限日が入力されている',finals.length>0&&finals.every(r=>String(r.name||'').trim()&&money(r.amount)&&r.method&&ledger.day(r.invoice)&&ledger.day(r.due)));add('最終金の入金カードが出力済である',finals.length>0&&finals.every(r=>(j.history||[]).some(h=>h.type==='請求書'&&h.incomeCardId===r.id)));
}else throw Error('操作を確認してください。');return items;}
function transition(db,id,kind,date){if(!ledger.day(date))throw Error('日付を入力してください。');const opened=cash.open(db,id),j=opened.job,key={order:'ordered',completion:'completed',posting:'posted'}[kind];if(!key||j.lost||j[key])throw Error('この工事ではこの操作を行えません。');if(checks(db,id,kind).some(r=>!r.ok))throw Error('必要条件がそろっていません。');if(kind!=='order'&&(!ledger.day(j.ordered)||date<j.ordered)||kind==='posting'&&date<j.completed)throw Error('確定日付の順序を確認してください。');const next=structuredClone(db),target=next.jobs.find(j=>j.id===id);target[key]=date;if(kind==='order')target.guestEditorIds=[];return next;}
const api={checks,transition,budgetMatch,budgetDiagnostic};if(typeof module==='object'&&module.exports)module.exports=api;else root.progressModel=api;})(typeof window==='object'?window:globalThis);
