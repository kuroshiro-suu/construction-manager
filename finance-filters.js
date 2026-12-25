/* 期間選択で input が届かない場合も、検索時に現在の入力値を読み直す。 */
window.bindFinanceFilters=function(apply){
 const button=document.getElementById('apply-filter'),filters=button.closest('.filters');
 const result=document.createElement('p');
 result.className='filter-result';
 result.setAttribute('role','status');
 filters.after(result);
 const count=document.getElementById('count')||document.getElementById('list-count');
 const clear=()=>{result.textContent='';};
 filters.addEventListener('input',clear);
 filters.addEventListener('change',clear);
 filters.addEventListener('click',e=>{if(e.target.closest('button')!==button)clear();});
 document.querySelectorAll('[id^="period-"]').forEach(node=>node.addEventListener('click',clear));
 const dates=[...filters.querySelectorAll('input[type=date],input[type=month]')];
 for(const field of dates)field.addEventListener('change',apply);
 button.addEventListener('click',()=>{
  clear();
  for(const field of dates)if(!field.reportValidity())return;
  const start=document.getElementById('start'),end=document.getElementById('end');
  if(start?.value&&end?.value&&start.value>end.value){
   result.textContent='終了日は開始日以降にしてください。';end.focus();return;
  }
  apply();
  const matched=count.textContent.match(/^(\d+)件表示/);
  result.textContent=matched?'検索結果　'+matched[1]+'件':count.textContent;
 });
 filters.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input')){
   e.preventDefault();button.click();
  }
 });
 button.disabled=false;
};
