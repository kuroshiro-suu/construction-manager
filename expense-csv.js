/* 一覧で表示中の支出をExcelでも開けるCSVへ。空欄と確定0円を保持する。 */
(function(root){'use strict';
const keys=['date','content','amount','category','method','note'];
function cell(value){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function encode(rows){return '\uFEFF'+[['日付','内容','金額（税込）','種別','支払方法','メモ'],...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';}
const api={encode};if(typeof module==='object'&&module.exports)module.exports=api;else root.expenseCsv=api;
})(typeof window==='object'?window:globalThis);
