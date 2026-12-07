// Simula os serviços do Apps Script e respostas no formato documentado da SerpApi.
const fs=require('fs');
function rodar({preco=353,bag=['1 free carry-on'],reval=preco,max='800'}={}){
  const abas={}, props={SERPAPI_KEY:'x'}, mails=[]; let chamadas=0, gat=[];
  const aba=()=>{const d=[];return{d,getRange:(l,c,n=1,m=1)=>{const r={setNumberFormat:()=>r,setValues:v=>{v.forEach((x,i)=>d[l-1+i]=x.slice());return r},setValue:v=>{d[l-1][c-1]=v;return r}};return r},getDataRange:()=>({getDisplayValues:()=>d.map(x=>x.map(String))}),appendRow:x=>d.push(x),setFrozenRows(){},autoResizeColumns(){}}};
  const seg=(de,para,t)=>({airline:'Teste',flight_number:'T1',departure_airport:{id:de,time:t},arrival_airport:{id:para,time:t}});
  const g={
    SpreadsheetApp:{getActive:()=>({getId:()=>'id',getSheetByName:n=>abas[n],insertSheet:n=>abas[n]=aba()})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],getProperty_:0,setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k]})},CacheService:{getScriptCache:()=>({remove(){}})},
    ScriptApp:{newTrigger:f=>({timeBased:()=>({everyHours:()=>({create:()=>gat.push({getHandlerFunction:()=>f})})})}),getProjectTriggers:()=>gat.slice(),deleteTrigger:t=>gat=gat.filter(x=>x!==t)},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Session:{getEffectiveUser:()=>({getEmail:()=>'a@exemplo.test'})},
    MailApp:{sendEmail:(...a)=>mails.push(a)},
    UrlFetchApp:{fetch:u=>{chamadas++;const q=new URL(u).searchParams;let d;
      if(q.get('booking_token'))d={baggage_prices:{together:bag},booking_options:[{together:{book_with:'Vendedor',price:q.get('no_cache')?reval:preco}}]};
      else if(q.get('departure_token'))d={best_flights:[{price:preco,booking_token:'b',flights:[seg('CGH','CWB','2027-01-18 18:45')]}]};
      else d={best_flights:[{price:preco,departure_token:'d',flights:[seg('CWB','CGH','2027-01-15 08:45')]}]};
      return{getContentText:()=>JSON.stringify(d),getResponseCode:()=>200}}}
  };
  const api=new Function(...Object.keys(g),['Code.gs','Pix.gs'].map(f=>fs.readFileSync('../apps-script/'+f,'utf8')).join('\n')+';return{configurar,autorizarOrdem,verificar}')(...Object.values(g));
  api.configurar(); abas.Ordem.d.find(l=>l[0]==='preco_maximo')[1]=max; api.autorizarOrdem(); api.verificar(); api.verificar();
  const l=abas.Log.d.slice(1);
  return {decisao:l.map(x=>x[5]+': '+x[6]).join(' || '),emails:mails.length,chamadas,gatilhos:gat.length};
}
console.log('compra       ',rodar());
console.log('acima limite ',rodar({preco:900}));
console.log('sem bagagem  ',rodar({bag:['Carry-on fee R$ 50']}));
console.log('bagagem ?    ',rodar({bag:[]}));
console.log('sobe reval   ',rodar({reval:900}));
