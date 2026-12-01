/* 表示名の完全一致で名称を追従する。カード・実績・出力履歴は統合しない。 */
(function(root){'use strict';
function identities(data){return data?.ids||((data?.rows||[]).map((_,i)=>'legacy-'+i));}
function renameMap(before,after){
 const ids=identities(before),nextIds=identities(after),destinations=new Map();
 (before?.rows||[]).forEach((row,i)=>{const at=nextIds.indexOf(ids[i]);if(at<0)return;const name=after.rows[at][0],old=row[0];if(destinations.has(old)&&destinations.get(old)!==name)throw Error('同じ表示名が複数行にあります。名前を変更する場合は、同名の行をすべて同じ表示名にしてください。');destinations.set(old,name);});
 return Object.fromEntries([...destinations].filter(([old,name])=>old!==name));
}
function apply(db,map,cash){
 const next=structuredClone(db);let changedJobs=0,estimateRows=0,paymentCards=0,recordedCards=0;
 const renamed=name=>typeof name==='string'&&Object.hasOwn(map,name)?map[name]:name;
 for(const job of next.jobs||[]){let changed=false;
  for(const row of job.estimate?.rows||[])if(renamed(row.vendor)!==row.vendor){row.vendor=renamed(row.vendor);estimateRows++;changed=true;}
  for(const p of (next.payments||[]).filter(p=>p.job===job.id))if(renamed(p.vendor)!==p.vendor){p.vendor=renamed(p.vendor);paymentCards++;if(p.actual||p.actualAmount!==undefined&&p.actualAmount!==null&&p.actualAmount!==''||p.paid)recordedCards++;changed=true;}
  if(changed){changedJobs++;if(!job.posted&&job.estimate&&cash){const groups=cash.budgetGroups(job),seen=new Set();for(const p of next.payments.filter(p=>p.job===job.id&&!p.manual&&!p.splitFrom)){if(!Object.values(map).includes(p.vendor)||!groups.has(p.vendor))continue;p.budget=seen.has(p.vendor)?0:groups.get(p.vendor).gross;seen.add(p.vendor);}}}
 }
 return{db:next,names:map,changedJobs,estimateRows,paymentCards,recordedCards};
}
function totals(payments){
 const result=new Map();for(const p of payments){if(!p.vendor)continue;let item=result.get(p.vendor);if(!item){item={vendor:p.vendor,count:0,budget:0,amount:0,unknown:0,actual:0,unknownActual:0};result.set(p.vendor,item);}item.count++;item.budget+=Number(p.budget)||0;if(p.amount===null||p.amount===undefined||p.amount===''||!Number.isFinite(Number(p.amount))||Number(p.amount)<0)item.unknown++;else item.amount+=Number(p.amount)||0;
  if(p.actual&&(p.actualAmount===null||p.actualAmount===''))item.unknownActual++;else if(p.actual)item.actual+=Number(p.actualAmount===undefined?p.amount:p.actualAmount)||0;
 }return[...result.values()];
}
function confirmation(plan){return Object.entries(plan.names||{}).map(([old,name])=>'「'+old+'」→「'+name+'」').join('、')+'\n業者の表示名変更を、工事'+plan.changedJobs+'件の見積'+plan.estimateRows+'行・支払カード'+plan.paymentCards+'枚へ反映します。同じ表示名の手入力の支払先も対象です。カードは統合せず、支払金額・実績日・実績額・過去の帳票は保持します。よろしいですか？';}
const api={identities,renameMap,apply,totals,confirmation};if(typeof module==='object'&&module.exports)module.exports=api;else root.vendorNames=api;
})(typeof window==='object'?window:globalThis);
