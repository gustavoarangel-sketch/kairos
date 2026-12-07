// Carrega Code.gs + Pix.gs + Web.gs com serviços simulados (formato documentado da AbacatePay v2 e da SerpApi).
const fs=require('fs'), assert=require('assert');
function montar({chave='abc_dev_x',devMode=true,criar=200,pagaAoSimular=true,qr='data:image/png;base64,AAAA',preco=353,aoCriar=null}={}){
  const abas={}, props={SERPAPI_KEY:'x',PLANILHA_ID:'id'}, cache={}, mails=[], api_=[]; let gat=[], status='PENDING';
  if(chave!==null) props.ABACATEPAY_API_KEY=chave;
  let serp=0;
  const aba=()=>{const d=[];return{d,getRange:(l,c)=>{const r={setNumberFormat:()=>r,setValues:v=>{v.forEach((x,i)=>d[l-1+i]=x.slice());return r},setValue:v=>{d[l-1][c-1]=v;return r}};return r},getDataRange:()=>({getDisplayValues:()=>d.map(x=>x.map(String))}),appendRow:x=>d.push(x),setFrozenRows(){},autoResizeColumns(){}}};
  const seg=(de,para,t)=>({airline:'Teste',flight_number:'T1',departure_airport:{id:de,time:t},arrival_airport:{id:para,time:t}});
  const ss={getId:()=>'id',getSheetByName:n=>abas[n],insertSheet:n=>abas[n]=aba()};
  const resp=(c,d)=>({getResponseCode:()=>c,getContentText:()=>JSON.stringify(d)});
  let api;
  const ctl={setStatus:s=>status=s};
  const g={
    SpreadsheetApp:{getActive:()=>null,openById:()=>ss},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]??null,setProperty:(k,v)=>{assert(String(v).length<=9000,'propriedade grande demais');props[k]=v},deleteProperty:k=>delete props[k]})},
    CacheService:{getScriptCache:()=>({get:k=>cache[k]??null,put:(k,v,s)=>{assert(s<=21600);cache[k]=v},remove:k=>delete cache[k]})},
    ScriptApp:{newTrigger:f=>({timeBased:()=>({everyHours:()=>({create:()=>gat.push({getHandlerFunction:()=>f})})})}),getProjectTriggers:()=>gat.slice(),deleteTrigger:t=>gat=gat.filter(x=>x!==t)},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Session:{getEffectiveUser:()=>({getEmail:()=>'a@exemplo.test'})},
    MailApp:{sendEmail:(...a)=>mails.push(a)},HtmlService:{},Utilities:{sleep(){}},
    UrlFetchApp:{fetch:(u,o)=>{
      const url=new URL(u), q=url.searchParams;
      if(url.host==='api.abacatepay.com'){
        const rota=url.pathname.split('/').pop(); api_.push({rota,o,id:q.get('id')});
        assert.strictEqual(o.headers.Authorization,'Bearer abc_dev_x');
        const dados={id:'pix_char_1',status,devMode,brCode:'000201TESTE',brCodeBase64:qr,expiresAt:new Date(Date.now()+3600000).toISOString()};
        if(rota==='create'){ if(criar!==200) return resp(criar,{error:'Token de autenticação inválido ou ausente.'}); if(aoCriar)aoCriar(api); return resp(200,{data:dados,success:true,error:null}); }
        if(rota==='check') return resp(200,{data:{id:'pix_char_1',status},success:true,error:null});
        if(rota==='simulate-payment'){ if(pagaAoSimular) status='PAID'; return resp(200,{data:dados,success:true,error:null}); }
      }
      serp++; let d;
      if(q.get('booking_token'))d={baggage_prices:{together:['1 free carry-on']},booking_options:[{together:{book_with:'Vendedor de teste',price:preco}}]};
      else if(q.get('departure_token'))d={best_flights:[{price:preco,booking_token:'b',flights:[seg('CGH','CWB','2027-01-18 18:45')]}]};
      else d={best_flights:[{price:preco,departure_token:'d',flights:[seg('CWB','CGH','2027-01-15 08:45')]},{price:354,flights:[seg('CWB','CGH','2027-01-15 12:20')]}]};
      return resp(200,d)}}
  };
  api=new Function(...Object.keys(g),['Code.gs','Pix.gs','Web.gs'].map(f=>fs.readFileSync('../apps-script/'+f,'utf8')).join('\n')+';return{configurar,apiEstado,apiAutorizar,apiVerificar,apiCancelar,apiSimularPagamento,verificar,autorizarOrdem}')(...Object.values(g));
  api.configurar();
  return {api,ctl,props,cache,mails,api_,gat:()=>gat,serp:()=>serp,decisoes:()=>abas.Log.d.slice(1).map(x=>x[5]),motivos:()=>abas.Log.d.slice(1).map(x=>x[6])};
}
const ordem=t=>t.api.apiEstado().ordem;
const erro=f=>{try{f();return ''}catch(e){return e.message}};
const casos={
 'sem chave: compra simulada sem Pix':()=>{const t=montar({chave:null});t.api.apiAutorizar(ordem(t));const e=t.api.apiVerificar();
   assert.strictEqual(e.status,'comprada (simulada)');assert.strictEqual(e.modoPix,'desligado');assert.strictEqual(t.api_.length,0);assert.strictEqual(t.mails.length,1)},
 'fluxo completo com Pix':()=>{const t=montar();t.api.apiAutorizar(ordem(t));let e=t.api.apiVerificar();
   assert.strictEqual(e.status,'aguardando pagamento');assert.strictEqual(e.pix.qr,'data:image/png;base64,AAAA');assert.strictEqual(t.gat().length,0);
   assert.strictEqual(JSON.parse(t.api_[0].o.payload).data.amount,35300);
   t.api.verificar();assert.strictEqual(t.api_.filter(x=>x.rota==='create').length,1);
   assert(erro(()=>t.api.apiAutorizar(ordem(t))));assert(erro(()=>t.api.autorizarOrdem()));
   e=t.api.apiSimularPagamento();assert.strictEqual(e.status,'comprada (simulada)');assert(e.pix.pago);assert(!t.cache.PIX_QR);
   assert.deepStrictEqual(t.api_.map(x=>x.rota),['create','check','simulate-payment','check']);
   assert.deepStrictEqual(t.decisoes(),['Aguardando pagamento','Compra simulada']);assert.strictEqual(t.mails.length,2);
   assert(erro(()=>t.api.apiSimularPagamento()));assert.strictEqual(t.mails.length,2)},
 'valor com centavos':()=>{const t=montar({preco:352.57});t.api.apiAutorizar(ordem(t));t.api.apiVerificar();assert.strictEqual(JSON.parse(t.api_[0].o.payload).data.amount,35257)},
 'chave de produção é recusada sem nenhuma chamada':()=>{const t=montar({chave:'abc_prod_x'});assert(/teste/.test(erro(()=>t.api.apiAutorizar(ordem(t)))));
   assert.strictEqual(t.api.apiEstado().modoPix,'chave recusada');assert.strictEqual(t.api_.length,0);assert.strictEqual(t.serp(),0);assert.strictEqual(t.api.apiEstado().status,'rascunho')},
 'chave trocada para produção com ordem ativa':()=>{const t=montar();t.api.apiAutorizar(ordem(t));t.props.ABACATEPAY_API_KEY='abc_prod_x';assert(erro(()=>t.api.apiVerificar()));assert.strictEqual(t.serp(),0);assert.strictEqual(t.api_.length,0)},
 'cobrança sem devMode não é exibida':()=>{const t=montar({devMode:false});t.api.apiAutorizar(ordem(t));assert(/teste/.test(erro(()=>t.api.apiVerificar())));const e=t.api.apiEstado();assert.strictEqual(e.status,'ativa');assert.strictEqual(e.pix,null)},
 'erro 401 ao criar mantém a ordem ativa':()=>{const t=montar({criar:401});t.api.apiAutorizar(ordem(t));assert(/Token/.test(erro(()=>t.api.apiVerificar())));assert.strictEqual(t.api.apiEstado().status,'ativa');assert.deepStrictEqual(t.decisoes(),['Erro']);assert.strictEqual(t.mails.length,0)},
 'sem confirmação PAID não conclui':()=>{const t=montar({pagaAoSimular:false});t.api.apiAutorizar(ordem(t));t.api.apiVerificar();assert(/não confirmado/.test(erro(()=>t.api.apiSimularPagamento())));assert.strictEqual(t.api.apiEstado().status,'aguardando pagamento')},
 'já pago na API conclui sem simular de novo':()=>{const t=montar();t.api.apiAutorizar(ordem(t));t.api.apiVerificar();t.ctl.setStatus('PAID');assert.strictEqual(t.api.apiSimularPagamento().status,'comprada (simulada)');assert(!t.api_.some(x=>x.rota==='simulate-payment'))},
 'expirado pela API':()=>{const t=montar();t.api.apiAutorizar(ordem(t));t.api.apiVerificar();t.ctl.setStatus('EXPIRED');const e=t.api.apiSimularPagamento();assert.strictEqual(e.status,'pix expirado');assert.strictEqual(e.pix,null)},
 'expirado pelo prazo ao atualizar a página':()=>{const t=montar();t.api.apiAutorizar(ordem(t));t.api.apiVerificar();const p=JSON.parse(t.props.PIX);p.venceEm='2020-01-01T00:00:00Z';t.props.PIX=JSON.stringify(p);const e=t.api.apiEstado();assert.strictEqual(e.status,'pix expirado');assert.strictEqual(t.decisoes().pop(),'Não comprou')},
 'cancelar durante a espera':()=>{const t=montar();t.api.apiAutorizar(ordem(t));t.api.apiVerificar();const e=t.api.apiCancelar();assert.strictEqual(e.status,'cancelada');assert.strictEqual(e.pix,null);assert(erro(()=>t.api.apiSimularPagamento()))},
 'cancelar enquanto o Pix é criado':()=>{const t=montar({aoCriar:a=>a.apiCancelar()});t.api.apiAutorizar(ordem(t));const e=t.api.apiVerificar();assert.strictEqual(e.status,'cancelada');assert.strictEqual(e.pix,null)},
 'acima do limite não gera Pix':()=>{const t=montar({preco:900});t.api.apiAutorizar(ordem(t));t.api.apiVerificar();assert.strictEqual(t.api_.length,0)},
};
let falhas=0;
for(const [n,f] of Object.entries(casos)){try{f();console.log('ok   ',n)}catch(e){falhas++;console.log('FALHA',n,'-',e.message)}}
console.log(Object.keys(casos).length-falhas,'de',Object.keys(casos).length);
// estados reais do servidor para fotografar a página
const t=montar({preco:352.57});t.api.apiAutorizar(ordem(t));const a=t.api.apiVerificar();
fs.writeFileSync('estado_aguardando.json',JSON.stringify(a));fs.writeFileSync('estado_pago.json',JSON.stringify(t.api.apiSimularPagamento()));
