/* 工事別の請求・支払予定と実入出金を分けて保存する。 */
(() => {
'use strict';
const el=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const yen=value=>Number(value).toLocaleString('ja-JP');
const fieldHints={income:{actual:'実際に入金された日です。これから入金される予定は「入金期限日」に入力してください',amount:'今回請求する金額',invoice:'請求書に記載する請求日',due:'請求書に記載する入金期限日',note:'請求書に記載する備考（任意）'},payment:{actual:'実際に支払った日（クレジット払いは口座引落日）です。これから支払う予定は「支払予定日」に入力してください',amount:'業者の請求書などを確認し、支払額が確定したら入力してください',due:'自社の締め日・支払日や業者の指定を確認してください。クレジット払いは引落予定日を入力し、決済日（カード利用日）は備考に残してください。会計処理の確認に両方の日付が役立ちます。',completed:'この取引先の工事完了日です（工事全体の完工日とは別）',note:'必要に応じて補足事項を記入してください（任意）'}};
let incomes=[{name:'御請求書',amount:'330000',method:'振込',invoice:'',due:'',actual:'',note:''}];
let payments=[
 {vendor:'リンナイ',budget:187000,amount:'',completed:'',due:'',actual:'',note:''},
 {vendor:'岡山設備',budget:55000,amount:'',completed:'',due:'',actual:'',note:''},
 {vendor:'岡山クリーン',budget:11000,amount:'',completed:'',due:'',actual:'',note:''}
];
const jobId=new URLSearchParams(location.search).get('id');let fingerprint=null,loadedJob=null;
if(jobId){try{const data=window.cashStore.open(JSON.parse(window.appStorage.getItem(window.cashStore.KEY)),jobId);incomes=data.incomes;if(!incomes.length)incomes.push({id:crypto.randomUUID(),createdAt:new Date().toISOString(),name:'',amount:'',method:'',invoice:'',due:'',actual:'',note:'',completionInvoice:false});payments=data.payments;fingerprint=data.fingerprint;loadedJob=data.job;document.querySelector('.summaries>div:first-child h2').textContent=loadedJob.ordered?'契約金額':'見積金額';document.querySelector('.eyebrow').textContent=(window.cloudRuntime?.jobNo||loadedJob.id)+' ／ '+loadedJob.name;const cashHelp=document.getElementById('cash-help');if(cashHelp)cashHelp.textContent='この工事の請求・支払予定と、実際の入出金を入力する画面です。変更後は「入金・支払を保存」を押してください。';const rate=loadedJob.taxRate??10;document.querySelectorAll('.summaries>div').forEach((block,i)=>{if(i<2){const net=i===0?loadedJob.contract:loadedJob.budget;const tax=net==null?null:Math.floor(net*rate/100);const vals=block.querySelectorAll('dd');[net,tax,net==null?null:net+tax].forEach((v,j)=>vals[j].textContent=v==null?'—':yen(v));}});}catch(err){el('status').textContent=err.message;document.querySelectorAll('button').forEach(b=>b.disabled=true);throw err;}}
const saveButton=document.createElement('button');saveButton.textContent='入金・支払を保存';saveButton.id='save-cash';saveButton.className='cash-save-button';const saveBar=document.createElement('div');saveBar.className='cash-save-bar';el('status').before(saveBar);saveBar.append(el('status'),saveButton);saveButton.hidden=!jobId;let saving=false,dirty=false,feedbackTimer=null;const confirmedPaymentIds=new Set();
function saveFeedback(state,message){clearTimeout(feedbackTimer);saveButton.dataset.saveState=state;saveButton.textContent={saving:'保存中…',saved:'✓ 保存しました',error:'保存を再試行',dirty:'入金・支払を保存（未保存）',idle:'入金・支払を保存'}[state];saveBar.setAttribute('aria-busy',String(state==='saving'));if(message)el('status').textContent=message;if(state==='saved'){if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)saveButton.animate?.([{boxShadow:'0 0 0 0 #2e5f8755'},{boxShadow:'0 0 0 6px #2e5f8700'}],{duration:650});feedbackTimer=setTimeout(()=>{if(!saving&&!dirty&&saveButton.dataset.saveState==='saved')saveFeedback('idle');},3000);}}
function markDirty(){if(!jobId||saving)return;dirty=true;saveFeedback('dirty','未保存の変更があります。');}

function currentToday(){return window.cashLedger.japanToday();}
async function saveCash(){if(!jobId)return false;if(saving)return false;saving=true;saveButton.disabled=true;saveFeedback('saving','保存中です…');const inputCopy=structuredClone(incomes),paymentCopy=structuredClone(payments),controls=[...document.querySelectorAll('main input,main select,main button')].map(e=>[e,e.disabled]);for(const[e]of controls)e.disabled=true;let success=false;const work=async()=>{try{if(window.cloudRuntime)await window.cloudRuntime.checkAccess();const latest=JSON.parse(window.appStorage.getItem(window.cashStore.KEY));const result=window.cashStore.save(latest,jobId,inputCopy,paymentCopy,fingerprint,{confirmedPaymentIds:[...confirmedPaymentIds],today:currentToday()});window.appStorage.setItem(window.cashStore.KEY,JSON.stringify(result.db));if(window.cloudRuntime)await window.cloudRuntime.flush();const restored=window.cashStore.open(result.db,jobId);fingerprint=restored.fingerprint;loadedJob=restored.job;incomes=restored.incomes;payments=restored.payments;confirmedPaymentIds.clear();renderIncome();renderPayments();dirty=false;const time=new Date().toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false});saveFeedback('saved','✓ '+time+' に入金・支払を保存しました。');success=true;}catch(err){dirty=true;saveFeedback('error','保存できませんでした。'+err.message);}};try{if(navigator.locks)await navigator.locks.request('construction-demo-write',work);else await work();}catch(err){dirty=true;saveFeedback('error','保存できませんでした。'+err.message);}finally{for(const[e,disabled]of controls)e.disabled=disabled;saving=false;saveButton.disabled=false;}return success;}
saveButton.onclick=saveCash;
function input(group,index,key,label,type='text',extra='') {
 const row=group==='income'?incomes[index]:payments[index];
 const hint=key==='actual'?'':fieldHints[group][key]||'';const attrs=`aria-label="${group==='income'?'入金'+(index+1):row.vendor+' 支払'+(index+1)} ${label}" data-group="${group}" data-index="${index}" data-key="${key}"`;const control=key==='note'?`<textarea ${attrs} rows="2">${esc(row[key])}</textarea>`:`<input ${attrs} type="${type}" value="${esc(row[key])}" ${type==='number'?'data-money min="0" step="1"':''} ${key==='actual'?'max="'+currentToday()+'"':''} ${extra}>`;const clear=type==='date'?`<button type="button" class="date-clear" data-clear-date aria-label="${esc((group==='income'?'入金'+(index+1):row.vendor+' 支払'+(index+1))+' '+label+'を消去')}" ${row[key]?'':'disabled'}>消去</button>`:'';return `<label class="cash-field cash-field--${key}"><span>${label}${clear}${hint?'<small class="field-note">※'+hint+'</small>':''}</span>${control}</label>`;
}
function currentPosition(){try{return window.cashLedger.position({...loadedJob,id:jobId||'sample',income:incomes.map((r,i)=>({...r,id:r.id||'sample-income-'+i}))},payments.map((r,i)=>({...r,id:r.id||'sample-payment-'+i,job:jobId||'sample'})));}catch{return null;}}
function balance(group,row){const position=currentPosition();return position?.[group==='income'?'incomes':'payments'].find(r=>r.id===(row.id||'sample-'+group+'-'+(group==='income'?incomes:payments).indexOf(row)));}
function stateLabel(group,row){if(group==='payment'&&window.cashLedger.pendingPayment(row))return '実績支払額未入力';if(group==='payment'&&row.amount!==''&&Number(row.amount)===0)return '支払不要';const b=balance(group,row);if(!b)return '入力内容を確認';if(b.remaining===0){if(b.adjusted)return b.cash?'精算済（調整あり）':'精算済（調整）';return group==='income'?(row.actual?'入金済':'入金済（日付未入力）'):(row.actual?'支払済':'支払済（日付未入力）');}if(b.cash>0)return group==='income'?'一部入金':'一部支払';return group==='income'?'未入金':'未払';}
function state(group,index){const row=group==='income'?incomes[index]:payments[index],b=balance(group,row);return '<span class="state '+(b?.remaining===0?'done':'')+'" id="state-'+group+'-'+index+'">'+stateLabel(group,row)+'</span>';}
function remaining(group,row,i){const b=balance(group,row);return '<p class="card-remaining">'+(group==='income'?'この請求の未入金額（調整後）':'この支払の未払額（調整後）')+' <strong id="remaining-'+group+'-'+i+'">'+(b?.remaining==null?'—':yen(b.remaining)+'円')+'</strong></p>';}
function adjustmentCards(row){const cancelled=new Set((loadedJob?.settlementCancellations||[]).map(c=>c.adjustmentId));return (loadedJob?.settlementAdjustments||[]).filter(a=>a.income===row.id).map(a=>'<div class="linked-adjustment"><strong>'+(cancelled.has(a.id)?'取消済：':'')+esc({offset:'相殺',badDebt:'回収不能',correction:'請求訂正'}[a.kind])+' '+(a.kind==='correction'&&a.direction==='increase'?'+':'−')+yen(a.amount)+'円</strong><span>対象：'+esc(row.name||'名称未入力')+'</span><span>'+esc(a.date)+' ／ '+esc(a.reason)+'</span></div>').join('');}
const rowValue=v=>v!==null&&v!==undefined&&String(v).trim()!=='';
function removeButton(group,row,i){const rows=group==='income'?incomes:payments,reason=window.cashStore.deletionReason(loadedJob||{},group,rows,i);if(reason&&(group!=='payment'||!window.cashStore.isAddedPayment(rows,i)))return '';return `<span class="card-remove-control"><button class="split-button" data-remove-card="${group}" data-remove-index="${i}" ${reason?'disabled title="'+esc(reason)+'" aria-label="削除できません：'+esc(reason)+'"':''}>削除</button>${reason?'<small class="card-remove-reason">'+esc(reason)+(group==='payment'&&row.paid&&!row.actual&&!rowValue(row.actualAmount)?' 実績欄を空にした場合は、先に「入金・支払を保存」を押してください。':'')+'</small>':''}</span>`;}
function refreshRemoveButtons(){document.querySelectorAll('[data-card-remove-slot]').forEach(slot=>{const group=slot.dataset.cardRemoveSlot,index=Number(slot.dataset.cardIndex),row=(group==='income'?incomes:payments)[index];slot.innerHTML=removeButton(group,row,index);});}
function invoiceRequirements(row){return '<strong>請求書の出力条件</strong><br>共通：請求名・入金額・請求日が入力されていることが必要'+(row.completionInvoice?'<br>最終金：完工（工事情報の完工日が入力されている）であることと、他の請求書がすべて出力済みであることが必要':'');}
function inputHelp(group){const names={actual:group==='payment'?'実績支払日':'実績入金日',amount:group==='payment'?'確定支払額（税込）':'入金額（税込）',invoice:'請求日',due:group==='payment'?'支払予定日':'入金期限日',completed:'完了日',note:'備考'};return '<details class="cash-input-help"><summary>入力のヒント</summary><dl>'+Object.entries(fieldHints[group]).map(([key,hint])=>'<div><dt>'+names[key]+'</dt><dd>'+hint+'</dd></div>').join('')+'</dl>'+(group==='payment'?'<p>※支払実績欄は日付だけ先に保存できます。金額は後ほど、分かり次第入力できます。</p>':'')+'</details>';}
function comparison(group,i){
 const payment=group==='payment';
 return `<div class="cash-comparison"><div class="cash-pair-head"><strong>${payment?'確定額・支払予定':'請求・入金予定'}</strong><strong>${payment?'支払実績':'入金実績'}</strong></div>
 <div class="cash-pair cash-pair--amount">${payment?input(group,i,'amount','確定支払額（税込）','number','placeholder="未確定"'):input(group,i,'amount','入金額（税込）','number')}${input(group,i,'actualAmount',payment?'実績支払額（税込）':'実績入金額','number')}</div>
 <div class="cash-pair cash-pair--date">${input(group,i,'due',payment?'支払予定日':'入金期限日','date')}${input(group,i,'actual',payment?'実績支払日':'実績入金日','date')}</div>
 ${payment?'<p class="cash-actual-help">※支払実績欄は日付だけ先に保存できます。金額は後ほど、分かり次第入力できます。</p>':''}</div>`;
}
function renderIncome(){
 el('income-cards').innerHTML=incomes.map((row,i)=>`<article aria-label="入金カード${i+1}"><div class="card-heading"><h3>入金 ${i+1}</h3><span data-card-remove-slot="income" data-card-index="${i}">${removeButton('income',row,i)}</span>${inputHelp('income')}${state('income',i)}</div><div class="cash-card-form">
 <div class="cash-metadata">${input('income',i,'name','請求名','text','list="invoice-names"')}<label class="cash-field cash-field--method"><span>入金方法</span><select aria-label="入金${i+1} 入金方法" data-group="income" data-index="${i}" data-key="method"><option value="">選択</option>${['振込','現金','クレジット'].map(v=>`<option ${row.method===v?'selected':''}>${v}</option>`).join('')}</select></label>${input('income',i,'invoice','請求日','date')}</div>
 ${comparison('income',i)}${input('income',i,'note','備考')}<label class="final-payment"><input type="checkbox" data-group="income" data-index="${i}" data-key="completionInvoice" ${row.completionInvoice?'checked':''}>最終金 <small>この請求が最終請求の場合に✓</small></label></div><div class="income-card-actions">${remaining('income',row,i)}<div class="card-footer"><span>請求書：${loadedJob?.history?.some(h=>h.incomeCardId===row.id&&h.type==='請求書')?'出力済':'未出力'}</span><button data-adjust="${i}">調整を追加</button><button data-invoice="${i}">請求書出力</button></div></div><p class="invoice-requirements" id="invoice-requirements-${i}">${invoiceRequirements(row)}</p><p class="invoice-feedback" id="invoice-feedback-${i}" role="status" aria-live="polite"></p>${adjustmentCards(row)}</article>`).join('');
}
function renderPayments(){
 el('payment-cards').innerHTML=payments.map((row,i)=>`<article aria-label="${esc(row.vendor)}の支払カード"><div class="card-heading"><h3>${esc(row.vendor)}</h3><button class="split-button" data-split="${i}" ${loadedJob?.posted?'disabled':''}>分ける</button><span data-card-remove-slot="payment" data-card-index="${i}">${removeButton('payment',row,i)}</span>${inputHelp('payment')}${state('payment',i)}</div><div class="cash-card-form">
 ${row.manual?input('payment',i,'vendor','支払先'):''}<div class="cash-metadata payment-metadata"><div class="budget"><span>実行予算（税込）</span><output>${yen(row.budget)}</output></div>${input('payment',i,'completed','完了日','date')}</div>
 ${comparison('payment',i)}${input('payment',i,'note','備考')}</div>${remaining('payment',row,i)}</article>`).join('');
 updateSummary();
}
function updateSummary(){
 const complete=payments.every(row=>row.amount!==''&&Number.isFinite(Number(row.amount))&&Number(row.amount)>=0);
 el('confirmed-total').textContent=complete?yen(payments.reduce((sum,row)=>sum+Number(row.amount),0)):'未確定';
}
function change(event){
 const input=event.target;if(!input.dataset.group)return;markDirty();
 const group=input.dataset.group,index=Number(input.dataset.index),key=input.dataset.key;
 const row=group==='income'?incomes[index]:payments[index];row[key]=input.type==='checkbox'?input.checked:input.value;
 for(const [g,rows] of [['income',incomes],['payment',payments]])rows.forEach((r,i)=>{const badge=el('state-'+g+'-'+i),b=balance(g,r);if(badge){badge.classList.toggle('done',b?.remaining===0);badge.textContent=stateLabel(g,r);}const remaining=el('remaining-'+g+'-'+i);if(remaining)remaining.textContent=b?.remaining==null?'—':yen(b.remaining)+'円';});
 if(group==='income'&&key==='completionInvoice'){const hint=el('invoice-requirements-'+index);if(hint)hint.innerHTML=invoiceRequirements(row);}
 refreshRemoveButtons();document.querySelectorAll('[data-clear-date]').forEach(button=>{const date=button.closest('label').querySelector('input[type="date"]');button.disabled=!date.value||date.disabled||date.readOnly;});if(group==='payment'&&key==='amount')updateSummary();if(group==='payment'&&key==='vendor')input.closest('article').querySelector('h3').textContent=input.value||'支払先未入力';
}
el('add-payment').disabled=!!loadedJob?.posted;el('add-payment').addEventListener('click',()=>{if(loadedJob?.posted){el('status').textContent='計上後の追加は追加工事で登録してください。';return;}markDirty();payments.push({id:crypto.randomUUID(),createdAt:new Date().toISOString(),job:jobId,vendor:'',manual:true,budget:0,amount:'',completed:'',due:'',actual:'',actualAmount:'',note:''});renderPayments();el('status').textContent='支払カードを追加しました。支払先と金額等を入力して保存してください。';});
document.addEventListener('input',change);document.addEventListener('change',change);
el('add-income').addEventListener('click',()=>{markDirty();incomes.push({id:crypto.randomUUID(),createdAt:new Date().toISOString(),name:'',amount:'',method:'',invoice:'',due:'',actual:'',note:'',completionInvoice:false});renderIncome();el('status').textContent='入金カードを追加しました。';});
document.addEventListener('click',async event=>{
 const clearDate=event.target.closest('[data-clear-date]');if(clearDate){event.preventDefault();const input=clearDate.closest('label').querySelector('input[type="date"]');if(saving||clearDate.disabled||input.disabled||input.readOnly)return;input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));el('status').textContent='日付を消去しました。「入金・支払を保存」で反映します。';return;}
 const remove=event.target.closest('[data-remove-card]');if(remove){const group=remove.dataset.removeCard,index=Number(remove.dataset.removeIndex),rows=group==='income'?incomes:payments,reason=window.cashStore.deletionReason(loadedJob||{},group,rows,index);if(reason){el('status').textContent=reason;return;}if(group==='payment'){const row=rows[index],adjustments=window.cashLedger.activeAdjustments(loadedJob||{}).filter(a=>a.payment===row.id),hasInput=['amount','completed','due','note'].some(k=>rowValue(row[k]));if((hasInput||adjustments.length)&&!window.confirm('「'+(row.vendor||'支払先未入力')+'」の支払カードを削除します。入力済みの金額・日付・備考も削除されます。'+(adjustments.length?'関連する相殺調整'+adjustments.length+'件も取り消し、入金側の未入金残額を元に戻します。調整の取消履歴は残ります。':'')+'よろしいですか？'))return;confirmedPaymentIds.add(row.id);window.cashStore.cancelPaymentAdjustments(loadedJob,[row]);}markDirty();rows.splice(index,1);renderIncome();renderPayments();el('status').textContent=(group==='payment'?'支払':'入金')+'カードを削除しました。「入金・支払を保存」で反映します。';return;}
 const adjust=event.target.closest('[data-adjust]');if(adjust){const row=incomes[Number(adjust.dataset.adjust)];if(!jobId||!row.name||row.amount===''){el('status').textContent='調整元の請求名・金額を入力して保存してください。';return;}if(await saveCash())location.href=window.jobHrefFor('settlement.html?id='+encodeURIComponent(jobId)+'&income='+encodeURIComponent(row.id));return;}
 const split=event.target.closest('[data-split]');
 if(split){if(loadedJob?.posted){el('status').textContent='計上後の追加は追加工事で登録してください。';return;}const index=Number(split.dataset.split);markDirty();payments.splice(index+1,0,{id:crypto.randomUUID(),createdAt:new Date().toISOString(),job:jobId,splitFrom:payments[index].splitFrom||payments[index].id,vendor:payments[index].vendor,budget:0,amount:'',completed:'',due:'',actual:'',note:''});renderPayments();el('status').textContent='元のカードをそのまま残し、直下に支払カードを追加しました。';}
 const invoiceButton=event.target.closest('[data-invoice]');
 if(invoiceButton){
  const index=Number(invoiceButton.dataset.invoice),row=incomes[index];
  const feedback=message=>{el('status').textContent=message;const near=el('invoice-feedback-'+index);if(near)near.textContent=message;};
  if(saving){feedback('保存中です。完了後にもう一度押してください。');return;}
  try{
   if(!row?.invoice){feedback('請求書に記載する請求日を入力してください。');document.querySelector(`[data-group="income"][data-index="${index}"][data-key="invoice"]`)?.focus();return;}
   if(!String(row.name||'').trim()||row.amount===''||row.amount==null||!Number.isFinite(Number(row.amount))||Number(row.amount)<0){feedback('この入金カードの請求名・入金額を入力してください。');return;}
   if(row.completionInvoice&&incomes.some(r=>!r.completionInvoice&&!(loadedJob?.history||[]).some(h=>h.type==='請求書'&&h.incomeCardId===r.id))){feedback('前の請求書が発行されていません。最終金以外の請求書をすべて出力してください。');return;}
   if(row.completionInvoice&&!loadedJob?.completed){feedback('最終金の請求書は、完工している（工事情報の完工日が入力されている）場合に出力できます。');return;}
   if(!jobId){feedback('工事情報から入金・支払を開いてください。');return;}
   feedback('入力内容を保存して、請求書を開いています…');
   if(await saveCash()){location.href=window.jobHrefFor('report.html?id='+encodeURIComponent(jobId)+'&type=invoice&card='+encodeURIComponent(row.id));}
   else feedback('請求書を開けませんでした。'+(el('status').textContent||'保存内容を確認してください。'));
  }catch(error){feedback('請求書を開けませんでした。'+error.message);}
 }

});
const id=new URLSearchParams(location.search).get('id');if(id)el('back-link').href='construction.html?id='+encodeURIComponent(id);
el('settlement-link').addEventListener('click',async e=>{if(jobId){e.preventDefault();if(await saveCash())location.href=window.jobHrefFor('settlement.html?id='+encodeURIComponent(jobId));}});
function refreshActualDates(){for(const input of document.querySelectorAll('input[data-key="actual"]'))input.max=currentToday();}
window.addEventListener('focus',refreshActualDates);const actualDateTimer=setInterval(refreshActualDates,60000);window.addEventListener('pagehide',()=>clearInterval(actualDateTimer),{once:true});
renderIncome();renderPayments();refreshActualDates();
})();
