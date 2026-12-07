const fs=require('fs');
function rodar(codigos){let n=0,req;
 const g={PropertiesService:{getScriptProperties:()=>({getProperty:()=>'k'})},Utilities:{sleep(){}},HtmlService:{},
 UrlFetchApp:{fetch:(u,o)=>{req={u,o};const c=codigos[Math.min(n++,codigos.length-1)];return{getResponseCode:()=>c,getContentText:()=>JSON.stringify(c===200?{content:[{type:'thinking',thinking:''},{type:'text',text:'```json\n{"origem":"CWB"}\n```'}]}:{error:{message:'Overloaded'}})}}}};
 const f=new Function(...Object.keys(g),fs.readFileSync('../apps-script/Web.gs','utf8')+';return apiInterpretar')(...Object.values(g));
 try{console.log(codigos.join(','),'->',JSON.stringify(f('teste')),'chamadas',n)}catch(e){console.log(codigos.join(','),'->',e.message,'chamadas',n)}
 return req}
rodar([200]); rodar([529,200]); rodar([529]); const r=rodar([401]); console.log(r.u, JSON.parse(r.o.payload).model);
