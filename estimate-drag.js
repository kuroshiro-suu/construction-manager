/* 見積明細のドラッグ選択。スクロール中も同じ画面座標から選択端を追う。 */
(function(root){'use strict';
function edgeSpeed(point,start,end,margin=36){
 const band=Math.min(margin,(end-start)/3);
 if(band<=0)return 0;
 if(point<start+band)return -900*Math.min(1,Math.max(.08,(start+band-point)/band));
 if(point>end-band)return 900*Math.min(1,Math.max(.08,(point-end+band)/band));
 return 0;
}
function attach({root,viewport,start,extend,finish}){
 const doc=root.ownerDocument,win=doc.defaultView;let drag=null,frame=null,lastTime=null;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function area(){
  const r=viewport.getBoundingClientRect(),header=viewport.querySelector('thead');
  return {left:Math.max(0,r.left+viewport.clientLeft),right:Math.min(win.innerWidth,r.left+viewport.clientLeft+viewport.clientWidth),
   top:Math.max(0,r.top+viewport.clientTop,header?.getBoundingClientRect().bottom||0),bottom:Math.min(win.innerHeight,r.top+viewport.clientTop+viewport.clientHeight)};
 }
 function endpoint(a){
  if(!drag||a.right<=a.left||a.bottom<=a.top||!root.rows.length)return;
  const x=clamp(drag.x,a.left+1,a.right-1),y=clamp(drag.y,a.top+1,a.bottom-1);
  let lo=0,hi=root.rows.length-1;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(root.rows[mid].getBoundingClientRect().bottom<=y)lo=mid+1;else hi=mid;}
  const cells=root.rows[lo].cells;if(!cells.length)return;
  let col=0;while(col<cells.length-1&&cells[col].getBoundingClientRect().right<=x)col++;
  const td=cells[col];if(td.dataset.col===undefined)return;
  const key=td.dataset.row+':'+td.dataset.col;if(drag.cell!==key){drag.cell=key;extend(td);}
 }
 function stop(commit=false){
  if(!drag)return;const {id,capture}=drag;drag=null;
  if(frame!==null)win.cancelAnimationFrame(frame);frame=null;lastTime=null;
  viewport.classList.remove('is-range-dragging');
  try{if(capture.hasPointerCapture(id))capture.releasePointerCapture(id);}catch{}
  if(commit)finish?.();
 }
 function schedule(){if(drag&&frame===null)frame=win.requestAnimationFrame(tick);}
 function tick(time){
  frame=null;if(!drag)return;const a=area();
  if(a.right<=a.left||a.bottom<=a.top){stop();return;}
  const dt=lastTime===null?1/60:Math.min(32,Math.max(1,time-lastTime))/1000;lastTime=time;
  const x=edgeSpeed(drag.x,a.left,a.right),y=edgeSpeed(drag.y,a.top,a.bottom);
  const left=viewport.scrollLeft,top=viewport.scrollTop;
  if(x)viewport.scrollLeft+=x*dt;if(y)viewport.scrollTop+=y*dt;
  endpoint(a);
  if(drag&&(viewport.scrollLeft!==left||viewport.scrollTop!==top))schedule();else lastTime=null;
 }
 function down(event){
  if(event.button===2){event.preventDefault();return;}
  if(event.button!==0||event.pointerType==='touch')return;
  const td=event.target.closest('td[data-col]');if(!td||!root.contains(td))return;
  stop();if(start(td,event)===false)return;event.preventDefault();
  const capture=typeof event.target.setPointerCapture==='function'?event.target:viewport;
  drag={id:event.pointerId,capture,x:event.clientX,y:event.clientY,cell:td.dataset.row+':'+td.dataset.col};
  viewport.classList.add('is-range-dragging');
  try{capture.setPointerCapture(event.pointerId);}catch{}
  schedule();
 }
 function move(event){
  if(!drag||event.pointerId!==drag.id)return;
  if(!(event.buttons&1)){stop(true);return;}
  event.preventDefault();drag.x=event.clientX;drag.y=event.clientY;
  endpoint(area());schedule();
 }
 function up(event){if(drag&&event.pointerId===drag.id)stop(true);}
 function cancel(event){if(drag&&(!event||event.pointerId===undefined||event.pointerId===drag.id))stop();}
 function hidden(){if(doc.hidden)stop();}
 function key(event){if(event.key==='Escape')stop();}
 function scroll(){if(drag){endpoint(area());schedule();}}
 const listeners=[[root,'pointerdown',down],[doc,'pointermove',move],[doc,'pointerup',up],[doc,'pointercancel',cancel],
  [doc,'lostpointercapture',cancel],[viewport,'scroll',scroll],[win,'blur',cancel],[win,'pagehide',cancel],[win,'resize',cancel],
  [doc,'visibilitychange',hidden],[doc,'keydown',key]];
 for(const [target,type,fn]of listeners)target.addEventListener(type,fn);
 return {cancel:()=>stop(),destroy(){stop();for(const[target,type,fn]of listeners)target.removeEventListener(type,fn);}};
}
const api={attach,edgeSpeed};if(typeof module==='object'&&module.exports)module.exports=api;else root.estimateDrag=api;
})(typeof window==='object'?window:globalThis);
