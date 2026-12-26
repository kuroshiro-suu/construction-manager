/* 会社支出のブラウザ保存。記録を1件ずつ収支へ渡す。 */
(() => {
'use strict';
const el=id=>document.getElementById(id),keys=['date','content','amount','category','method','note'];
const labels={date:'日付',content:'内容',amount:'金額',category:'種別',method:'支払方法',note:'メモ'};
let businessType='';try{businessType=JSON.parse(window.appStorage.getItem('construction_business_v1')||'{}').businessType||'';}catch{}const categories=window.expenseOptions.categories(businessType);
el('business-type-notice').hidden=categories.length>0;el('business-type-notice').textContent=categories.length?'':'種別を選ぶには、設定 → 事業者情報で個人・法人を選択してください。既存の支出はそのまま残ります。';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const blank=()=>({date:'',content:'',amount:'',category:'',method:'',note:''});
const yen=n=>Number(n).toLocaleString('ja-JP')+'円';
const expenseKey=window.cashLedger.EXPENSE_KEY;let expenseSnapshot=window.appStorage.getItem(expenseKey),loadError='';let ledger=[];try{ledger=structuredClone(window.cashLedger.expenseRows(expenseSnapshot));}catch(err){loadError=err.message;}let nextId=Math.max(0,...ledger.map(r=>typeof r.id==='number'?r.id:0))+1,mode='new',newDraft=Array.from({length:5},blank),editDraft=null,draft=[],before=null,history=[];
async function saveLedger(next){if(loadError)throw Error(loadError);if(window.appStorage.getItem(expenseKey)!==expenseSnapshot)throw Error('別の画面で支出が変更されています。入力内容を控えて開き直してください。');const serialized=JSON.stringify({...JSON.parse(expenseSnapshot||'{"version":1}'),version:1,rows:next});window.cashLedger.expenseRows(serialized);el('entry-view').inert=true;el('register').disabled=true;
 try{
  window.appStorage.setItem(expenseKey,serialized);
  if(window.cloudRuntime)await window.cloudRuntime.flush();
  expenseSnapshot=serialized;ledger=next;
 }finally{el('entry-view').inert=false;el('register').disabled=false;}}
const cards=window.expenseOptions;
const pending=cards.pending;
let onlyWaiting=false,editIds=null,editOriginal='';
function beginEdit(){
 const rows=onlyWaiting?ledger.filter(pending):ledger;
 editIds=new Set(rows.map(r=>r.id));
 const items=rows.map(cards.editRow).sort((a,b)=>b.date.localeCompare(a.date));
 editOriginal=JSON.stringify(items);
 return items;
}
function mergedEdits(){
 // 絞り込み対象外の明細と、編集中に新規登録した明細を保護する。
 const changes=new Map(draft.map(r=>[r.id,cards.storeRow(r)]));
 return ledger.filter(r=>!editIds.has(r.id)||changes.has(r.id)).map(r=>changes.get(r.id)??r);
}
const displayDate=v=>v?v.replaceAll('-','/'):'未定';
const withNote=r=>({...r,date:pending(r)?r.card.due||'':r.date,displayNote:window.cashLedger.expenseNote(r,{compact:true}),note:window.cashLedger.expenseNote(r)});
const ledgerDate=row=>esc(displayDate(row.date))+(pending(row)&&row.date?'<small>（予定）</small>':'');
function methodChange(row,previous){
 if(row.method===previous)return;
 if(row.method==='カード')cards.startCard(row);
 else delete row.card;
}
function cardFields(row,i){
 if(row.method!=='カード')return '';
 const c=row.card;
 const button=(action,label)=>'<button type="button" data-action="'+action+'" data-index="'+i+'">'+label+'</button>';
 const field=(k,label,type)=>'<label>'+label+'<input data-index="'+i+'" data-card="'+k+'" type="'+type+'" value="'+esc(c[k])+'" '+(type==='number'?'min="0" step="1"':'')+'></label>';
 let body;
 if(!c)body='従来の登録内容を保持しています。'+button('convert','この日付・金額で引落し待ちに変更');
 else body=field('due','引落し予定日','date')+
 (c.settled?field('paidOn','実際の引落し日','date')+field('paid','引落し金額','number')+button('reopen','引落し待ちに戻す'):'');
 return '<tr class="card-detail '+(pending(row)?'waiting':'')+'"><td colspan="'+(mode==='edit'?7:6)+'"><div class="card-fields">'+body+'</div></td></tr>';
}
// 決済日はカード情報から表示し、自由記入分だけを note として保存する。
function cardCaption(row,key){
 if(!row.card)return '';
 if(key==='date')return '<span class="card-caption">決済日 <b>'+(row.card.settled?'引落し済':'引落し待ち')+'</b></span>';
 if(key==='note'&&row.date)return '<span class="card-caption">決済日 '+esc(displayDate(row.date))+'</span>';
 return '';
}
function refreshCard(i){
 const tr=el('entry-rows').querySelector('[data-line="'+i+'"]');
 if(!tr)return;
 if(tr.nextElementSibling?.classList.contains('card-detail'))tr.nextElementSibling.remove();
 tr.insertAdjacentHTML('afterend',cardFields(draft[i],i));
 const row=draft[i];
 tr.classList.toggle('waiting',pending(row));
 for(const key of ['date','note']){
  const input=tr.querySelector('[data-key="'+key+'"]');
  input.parentElement.querySelector('.card-caption')?.remove();
  input.insertAdjacentHTML('beforebegin',cardCaption(row,key));
  if(key==='date')input.setAttribute('aria-label',(i+1)+'行目 '+(row.card?'決済日':labels.date));
 }
}
function changeCard(button){
 const i=Number(button.dataset.index),row=draft[i];
 remember(draft);before=null;
 if(button.dataset.action==='convert')cards.startCard(row);
 else if(button.dataset.action==='reopen')Object.assign(row.card,{settled:false,paidOn:'',paid:''});
 refreshCard(i);updateTotal();
 el('entry-rows').querySelector('[data-index="'+i+'"][data-card="due"]')?.focus();
 status('内容を確認し、「'+el('register').textContent+'」で保存してください。');
}
function updateTotal(){
 el('draft-total').textContent=yen(sum(draft.map(cards.storeRow)));
}
const filled=row=>keys.some(key=>String(row[key]??'').trim()!=='');
const valid=row=>window.cashLedger.day(row.date)&&row.content.trim()!==''&&(row.amount===null||row.amount===''||Number.isSafeInteger(Number(row.amount))&&Number(row.amount)>=0)&&window.expenseOptions.validExtra(row);
function status(message){el('status').textContent=message;}
function sum(rows){return rows.reduce((n,row)=>n+(Number(row.amount)||0),0);}
function visibleRows(){
 if(onlyWaiting)return ledger.filter(pending).map(withNote).sort((a,b)=>(a.card.due||'9999').localeCompare(b.card.due||'9999')||b.date.localeCompare(a.date));
 const query=el('search').value.trim().toLowerCase(),month=el('month').value;
 const rows=ledger.map((r,index)=>({...withNote(r),_order:index})).filter(row=>(!month||row.date.startsWith(month))&&(!query||(row.content+' '+(row.category||'')+' '+(row.method||'')+' '+row.note).toLowerCase().includes(query))).sort((a,b)=>window.listOrder.newest({...a,sortDate:a.date},{...b,sortDate:b.date}));
 return rows;
}
let listedIds=[],settling=false;
function canSettle(){
 return window.appAccess?.can?.('finance',true)!==false;
}
function paymentLabel(row,index){
 if(!pending(row))return esc(row.method||'—');
 if(!canSettle())return 'カード<br>引落し待ち';
 return 'カード<label class="quick-paid"><input type="checkbox" data-settle="'+index+'" aria-label="'+esc(row.content+' '+yen(row.card.amount)+'を引落し済にする')+'">引落し済</label>';
}
async function settleFromList(event){
 const box=event.target;
 if(box.dataset.settle===undefined||!box.checked)return;
 box.checked=false;
 if(settling||!canSettle()||el('ledger-view').hidden)return;
 const id=listedIds[Number(box.dataset.settle)],row=ledger.find(r=>r.id===id);
 if(!row||!pending(row))return;
 const cell=box.closest('tr').querySelector('[data-label="メモ"]');
 let panel=cell.querySelector('.quick-date');
 const warn=message=>{
  status(message);
  let alert=cell.querySelector('.quick-error');
  if(!alert){alert=document.createElement('div');alert.className='quick-error';alert.setAttribute('role','alert');cell.append(alert);}
  alert.textContent=message;
 };
 if(editDraft)return warn('編集中の支出があります。「内容を編集」で変更を反映してからお試しください。');
 const today=window.cashLedger.japanToday(),item=cards.editRow(row);
 let paidOn=item.card.due;
 if(!paidOn||paidOn>today){
  if(!panel){
   panel=document.createElement('div');panel.className='quick-date';
   panel.innerHTML='<label>実際の引落し日<input type="date" min="'+esc(item.date)+'" max="'+today+'"></label><button type="button">確定</button><button type="button">取消</button>';
   cell.append(panel);
   const [save,cancel]=panel.querySelectorAll('button');
   save.onclick=()=>box.click();
   cancel.onclick=()=>{panel.remove();cell.querySelector('.quick-error')?.remove();box.focus();};
   panel.querySelector('input').focus();
   return;
  }
  paidOn=panel.querySelector('input').value;
 }
 Object.assign(item.card,{settled:true,paidOn,paid:item.amount});
 const error=cards.checkCard(item,window.cashLedger.day,today);
 if(error)return warn(error);
 settling=true;box.checked=true;el('ledger-view').inert=true;
 try{
  await saveLedger(ledger.map(r=>r===row?cards.storeRow(item):r));
  renderLedger();
  status(item.content+' '+yen(item.amount)+' を'+displayDate(paidOn)+'の引落し済にしました。');
 }catch(err){box.checked=false;warn(err.message);}
 finally{settling=false;el('ledger-view').inert=false;}
}
el('ledger-rows').addEventListener('change',settleFromList);
function renderLedger(){
 const waiting=ledger.filter(pending),filter=el('card-filter');
 if(!waiting.length)onlyWaiting=false;
 filter.hidden=!waiting.length;
 filter.textContent='カード引落し待ち　'+waiting.length+'件　'+yen(sum(waiting.map(r=>r.card)))+'（全期間）';
 filter.setAttribute?.('aria-pressed',String(onlyWaiting));
 const rows=visibleRows();
 listedIds=rows.map(row=>row.id);
 el('ledger-rows').innerHTML=rows.map((row,index)=>`<tr class="${pending(row)?'waiting':''}"><td data-label="日付">${ledgerDate(row)}</td><td data-label="内容">${esc(row.content)}</td><td data-label="金額" class="amount">${pending(row)?yen(row.card.amount):row.amount===null||row.amount===''?'未確定':yen(row.amount)}</td><td data-label="種別">${esc(row.category||'—')}</td><td data-label="支払方法">${paymentLabel(row,index)}</td><td data-label="メモ"><span class="expense-note-text">${esc(row.displayNote)||'—'}</span></td></tr>`).join('')||'<tr><td colspan="6" class="empty">該当する支出はありません。</td></tr>';
 const count=rows.filter(pending).length,unknown=rows.filter(r=>!pending(r)&&(r.amount===null||r.amount==='')).length;
 el('ledger-total').textContent=yen(sum(rows));el('list-count').textContent=`${rows.length}件表示 ／ 登録${ledger.length}件`+(unknown?' ／ 金額未確定 '+unknown+'件（合計に含めません）':'')+(count?' ／ 引落し待ち '+count+'件は合計対象外です。'+(canSettle()?'予定日・金額どおりなら「引落し済」にチェック。異なる場合は「内容を編集」で修正してください。':''):'');
}
function renderDraft(){
 el('entry-rows').innerHTML=draft.map((row,i)=>`<tr data-line="${i}" class="${pending(row)?'waiting':''}">${keys.map(key=>['category','method'].includes(key)?`<td data-label="${labels[key]}"><select data-row="${i}" data-key="${key}" aria-label="${i+1}行目 ${labels[key]}"><option value="">選択してください</option>${[...new Set([...(key==='category'?categories:window.expenseOptions.methods),...(row[key]?[row[key]]:[])])].map(v=>`<option value="${esc(v)}" ${v===row[key]?'selected':''}>${esc(v)}</option>`).join('')}</select></td>`:`<td data-label="${labels[key]}">${cardCaption(row,key)}<input data-row="${i}" data-key="${key}" aria-label="${i+1}行目 ${key==='date'&&row.card?'決済日':labels[key]}" type="${key==='date'?'date':key==='amount'?'number':'text'}" ${key==='amount'?'data-money min="0" step="1"':''} value="${esc(row[key])}"></td>`).join('')}${mode==='edit'?`<td class="expense-delete-cell"><button type="button" class="expense-delete" data-expense-delete="${i}" aria-label="${i+1}行目の支出を削除">削除</button></td>`:''}</tr>${cardFields(row,i)}`).join('')||(mode==='edit'?'<tr><td colspan="7" class="empty">支出はありません。「変更を反映」で保存します。</td></tr>':'');
 updateTotal();el('undo').disabled=!history.length;
}
function open(modeValue){
 mode=modeValue;draft=mode==='new'?newDraft:(editDraft??beginEdit());history=[];before=null;
 el('page-title').textContent=mode==='new'?'支出の新規登録':'支出の編集';
 el('entry-hint').innerHTML=mode==='new'?'領収書を見ながら、<strong>日付の順番を気にせず、どんどん入力してください。</strong> <strong>登録後は日付の新しい順に自動で並びます。</strong>':'登録済みの支出を修正・削除できます。削除は「変更を反映」で保存します。保存前は「元に戻す」で直前の操作を取り消せます。';
 el('expense-delete-heading').hidden=mode!=='edit';
 el('register').textContent=mode==='new'?'登録':'変更を反映';
 el('entry-hint').hidden=false;el('expense-page-description').textContent=mode==='new'?'新しい支出を入力する画面です。登録すると支出台帳の一覧に反映されます。':'変更内容は「変更を反映」で支出台帳へ保存します。';el('add-tools').hidden=mode!=='new';el('ledger-view').hidden=true;el('entry-view').hidden=false;renderDraft();status('');
 if(mode==='edit'&&editIds.size<ledger.length)el('entry-hint').textContent='編集中の明細を表示しています。ほかの明細は変更されません。「変更を反映」で保存します。';
 if(mode==='edit'&&onlyWaiting){
  const first=draft.findIndex(pending);
  if(first>=0)el('entry-rows').querySelector('[data-line="'+first+'"]')?.scrollIntoView({block:'center'});
 }
}
function back(message='',keepDraft=true){
 if(mode==='new')newDraft=draft; else if(keepDraft)editDraft=JSON.stringify(draft)===editOriginal?null:draft;
 el('entry-hint').hidden=true;el('expense-page-description').textContent='登録済みの支出を日付順に確認する画面です。新しい支出は「新規登録」、登録済みの内容は「内容を編集」から入力・修正できます。';el('entry-view').hidden=true;el('ledger-view').hidden=false;el('page-title').textContent='支出台帳';renderLedger();status(message);
}
document.addEventListener('app-parent-back',event=>{if(!el('entry-view').hidden){event.preventDefault();returnToLedger();}});
function remember(value){history.push(structuredClone(value));if(history.length>1)history.shift();el('undo').disabled=false;}
el('new-entry').addEventListener('click',()=>open('new'));el('edit-entry').addEventListener('click',()=>open('edit'));
function returnToLedger(){back(mode==='new'&&draft.some(filled)?'入力途中の内容は、このページを開いている間、新規登録画面に残しています。':mode==='edit'?'編集途中の内容は、このページを開いている間、編集画面に残しています。':'台帳へ戻りました。');}
el('back-ledger').addEventListener('click',returnToLedger);
function add(count){remember(draft);draft.push(...Array.from({length:count},blank));renderDraft();status(count+'行追加しました。');}
el('add-one').addEventListener('click',()=>add(1));el('add-ten').addEventListener('click',()=>add(10));
el('entry-rows').addEventListener('click',event=>{
 if(event.target.dataset?.action){changeCard(event.target);return;}
 const button=event.target.closest('[data-expense-delete]');if(!button||mode!=='edit')return;
 const index=Number(button.dataset.expenseDelete);if(!Number.isInteger(index)||index<0||index>=draft.length)return;
 remember(draft);draft.splice(index,1);before=null;renderDraft();gridController?.reset();
 status('削除対象にしました。「変更を反映」で保存します。「元に戻す」で取り消せます。');
});
el('entry-rows').addEventListener('focusin',event=>{if(event.target.matches('input,select'))before=structuredClone(draft);});
el('entry-rows').addEventListener('input',event=>{const input=event.target;if(!input.matches('input,select'))return;
 if(input.dataset.card){
  draft[Number(input.dataset.index)].card[input.dataset.card]=input.value;
 }else{
  const i=Number(input.dataset.row),row=draft[i],key=input.dataset.key,old=row[key];
  row[key]=input.value;
  if(key==='method')methodChange(row,old);
  if(key==='method'||row.card&&key==='date')refreshCard(i);
 }
 input.closest('tr').classList.remove('invalid');updateTotal();});
el('entry-rows').addEventListener('change',()=>{if(before&&JSON.stringify(before)!==JSON.stringify(draft)){remember(before);before=structuredClone(draft);}});
el('entry-rows').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[data-row]')){event.preventDefault();const i=Number(event.target.dataset.row)+(event.shiftKey?-1:1);el('entry-rows').querySelector(`[data-row="${i}"][data-key="${event.target.dataset.key}"]`)?.focus();}});
el('undo').addEventListener('click',()=>{if(!history.length)return;draft=history.pop();before=null;renderDraft();gridController?.reset();status('直前の操作を元に戻しました。');});
el('register').addEventListener('click',async()=>{
 if(el('register').disabled)return;
 const errors=[];
 for(const [i,row] of draft.entries()){
  if(!row.card)continue;
  const message=cards.checkCard(row,window.cashLedger.day,window.cashLedger.japanToday());
  if(message){status((i+1)+'行目 '+message);el('entry-rows').querySelector('[data-line="'+i+'"]')?.scrollIntoView({block:'center'});return;}
 }
 draft.forEach((row,i)=>{if((mode==='edit'||filled(row))&&!valid(row))errors.push(i);});
 if(errors.length){errors.forEach(i=>el('entry-rows').querySelector('[data-line="'+i+'"]').classList.add('invalid'));status(`${errors.map(i=>i+1).join('・')}行目の日付・内容・金額を確認してください。金額空欄は未確定として保存できます。「その他」はメモも必要です。入力途中の行はそのまま残しています。`);return;}
 if(mode==='new'){
  const entries=draft.filter(filled);if(!entries.length){status('入力した支出はまだありません。');return;}
  try{await saveLedger([...ledger,...entries.map(row=>({...cards.storeRow(row),id:nextId++,createdAt:new Date().toISOString()}))]);}catch(err){status(err.message);return;}newDraft=Array.from({length:5},blank);draft=newDraft;back(`${entries.length}件を保存しました。`+(entries.some(pending)?'引落し待ちは実際の引落し後に収支台帳へ反映します。':''));
 }else{const deleted=editIds.size-draft.length;try{await saveLedger(mergedEdits());}catch(err){status(err.message);return;}editDraft=null;back((deleted>0?`${deleted}件を削除し、`:'')+'支出の変更を保存しました。',false);}
});
el('card-filter').addEventListener('click',()=>{
 onlyWaiting=!onlyWaiting;el('search').value='';el('month').value='';renderLedger();
});
window.bindFinanceFilters?.(filterRows);
function filterRows(){onlyWaiting=false;renderLedger();}
el('search').addEventListener('input',filterRows);el('month').addEventListener('input',filterRows);el('clear-filter').addEventListener('click',()=>{onlyWaiting=false;el('search').value='';el('month').value='';renderLedger();});
const gridController=window.attachSimpleGrid({root:el('entry-rows'),columns:keys.length,keys,allowAppend:()=>mode==='new',read:()=>draft.map(row=>keys.map(key=>row[key])),commit:next=>{remember(draft);draft=next.map((row,i)=>{
 const item={...draft[i],...Object.fromEntries(keys.map((key,c)=>[key,row[c]]))};
 methodChange(item,draft[i]?.method);return item;
 });renderDraft();},undo:()=>el('undo').click(),status,normalize:(v,c)=>{if(c===0&&v){v=v.replaceAll('/','-');const match=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!match)throw Error('発生日は年/月/日で貼り付けてください。');v=match[1]+'-'+match[2].padStart(2,'0')+'-'+match[3].padStart(2,'0');const date=new Date(v+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==v)throw Error('発生日を確認してください。');}if(c===3&&v&&!categories.includes(v))throw Error('事業者区分に合った種別を選択してください。');if(c===4&&v&&!window.expenseOptions.methods.includes(v))throw Error('支払方法は候補から選択してください。');if(c===2&&v){v=v.trim().replaceAll(',','');if(!/^\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(Number(v)))throw Error('支出額は0以上の数値にしてください。');}return v;}});
el('csv-export').addEventListener('click',()=>{if(loadError){status(loadError);return;}const rows=visibleRows(),url=URL.createObjectURL(new Blob([window.expenseCsv.encode(rows.map(r=>pending(r)?{...r,date:r.date?r.date+'（予定）':'未定',note:'引落し待ち　'+r.note}:r))],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='支出台帳_'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('表示中の支出'+rows.length+'件をCSV出力しました。引落し待ちと未確定の金額欄は空欄です。');});
renderLedger();
if(loadError){status(loadError+' 既存データ保護のため編集を止めています。');el('csv-export').disabled=el('new-entry').disabled=el('edit-entry').disabled=true;}else if(new URLSearchParams(location.search).get('view')==='new')open('new');
})();
