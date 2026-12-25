/* 支出の簡易分類。会計上の仕訳は行わない。 */
(function(root){'use strict';
const individual=['経費','工事原価','経費（兼用）','交際費','給料','税金・保険の納付','借入返済','借入返済（兼用）','10万円以上','10万円以上（兼用）','プライベート','その他'];
const corporation=['経費','工事原価','経費（兼用）','交際費','役員報酬','給料','税金・保険の納付','借入返済','10万円以上','プライベート','その他'];
const methods=['現金','口座','カード','私費立替'];
const categories=type=>type==='individual'?[...individual]:type==='corporation'?[...corporation]:[];
const validExtra=row=>(!row.method||methods.includes(row.method))&&(row.category!=='その他'||String(row.note||'').trim()!=='');

const pending=row=>row.method==='カード' && row.card?.settled===false;
function startCard(row){
 row.card={due:'',settled:false,paidOn:'',paid:''};
}
function editRow(row){
 if(!row.card)return {...row};
 const {date,amount,due,settled}=row.card;
 return {...row,date,amount,card:{due,settled,paidOn:settled?row.date:'',paid:settled?row.amount:''}};
}
function storeRow(row){
 if(!row.card)return {...row};
 const {due,settled,paidOn,paid}=row.card;
 // 引落し待ちは実支出額を空欄にし、決済情報は引落し後も保持する。
 return {...row,card:{date:row.date,amount:row.amount,due,settled},
  date:settled?paidOn:row.date,amount:settled?paid:null};
}
function checkCard(row,day,today){
 const c=row.card;
 if(!c)return '';
 if(row.method!=='カード')return '支払方法を確認してください。';
 const money=v=>v!=null&&/^\d+$/.test(String(v))&&Number.isSafeInteger(Number(v));
 if(!money(row.amount))return '決済金額を入力してください。';
 if(c.due&&(!day(c.due)||c.due<row.date))return '引落し予定日は決済日以降にしてください。';
 if(c.settled){
  if(!day(c.paidOn)||c.paidOn<row.date||c.paidOn>today)return '実際の引落し日を決済日から今日までの範囲で入力してください。';
  if(!money(c.paid))return '引落し金額を入力してください。';
 }
 return '';
}
const api={categories,methods,validExtra,pending,startCard,editRow,storeRow,checkCard};if(typeof module==='object'&&module.exports)module.exports=api;else root.expenseOptions=api;
})(typeof window==='object'?window:globalThis);
