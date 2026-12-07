# Ponta a ponta: a página chama o código real do servidor (Code/Pix/Web.gs) com os serviços do Google e as APIs simulados.
import json, re, base64, io, random, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright
fontes={f:open('../apps-script/'+f,encoding='utf-8').read() for f in ('Code.gs','Pix.gs','Web.gs')}
t=open('testar_pix.js').read()
montar=t[t.index('function montar('):t.index('const ordem=t=>')]
alvo="      const url=new URL(u), q=url.searchParams;\n"
assert alvo in montar
montar=montar.replace(alvo,alvo+"      if(url.host==='api.anthropic.com') return resp(200,{content:[{type:'text',text:JSON.stringify(window.IA)}]});\n")
random.seed(1); im=Image.new('1',(29,29),1)
for x in range(29):
    for y in range(29): im.putpixel((x,y),random.randint(0,1))
b=io.BytesIO(); im.resize((290,290),0).save(b,'PNG'); qr='data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def pagina(preco):
    js=("<script>const assert=(c,m)=>{if(!c)throw Error(m)};assert.strictEqual=(a,b)=>assert(a===b,a+' != '+b);"
        "const fs={readFileSync:f=>("+json.dumps(fontes)+")[f.split('/').pop()]};"+montar+
        ";const T=montar({qr:"+json.dumps(qr)+",preco:"+str(preco)+"});T.props.ANTHROPIC_API_KEY='k';window.T=T;window.CHAMADAS=[];"
        "window.google={script:{run:(function m(ok,er){return new Proxy({},{get:(_,n)=>n==='withSuccessHandler'?f=>m(f,er):n==='withFailureHandler'?f=>m(ok,f):(...a)=>setTimeout(()=>{CHAMADAS.push(n);let r;try{r=JSON.parse(JSON.stringify(T.api[n]?T.api[n](...a):null))}catch(e){return er(e)}ok(r)},60)})})()}};</script>")
    # apiInterpretar não está no retorno de montar(): inclui
    js=js.replace('return{configurar,apiEstado,','return{apiInterpretar,configurar,apiEstado,')
    open('previa.html','w').write(open('../apps-script/Index.html').read().replace('<head>','<head>'+js,1))
COMPLETO=dict(origem='CWB',destino='CGH,GRU,VCP',data_ida='2027-01-15',data_volta='2027-01-18',ida_de='06:00',ida_ate='10:00',volta_de='17:00',volta_ate='22:00',preco_maximo=800,voo_direto='sim',bagagem_mao='sim',validade_dias=7)
res=[]
def conf(nome,c): res.append(c); print('ok   ' if c else 'FALHA',nome)
with sync_playwright() as p:
    nav=p.chromium.launch(); erros=[]
    def abrir(preco=352.57,larg=1100):
        pagina(preco); pg=nav.new_page(viewport={'width':larg,'height':900})
        pg.on('pageerror',lambda e:erros.append(str(e)))
        pg.goto(pathlib.Path('previa.html').resolve().as_uri()); pg.wait_for_function("!document.querySelector('#interpretar').matches(':disabled')"); return pg
    def interpretar(pg,ia,texto='pedido'):
        pg.evaluate('v=>window.IA=v',ia); pg.fill('#pedido',texto); pg.evaluate('CHAMADAS.length=0'); pg.click('#interpretar')
        pg.wait_for_function("document.querySelector('#aviso').className!=='ocupado'")
    st=lambda pg:pg.evaluate("T.api.apiEstado().status")
    for larg,suf in ((1100,'desk'),(390,'cel')):
        pg=abrir(larg=larg); pg.screenshot(path=f't_inicio_{suf}.png',full_page=True)
        interpretar(pg,COMPLETO)
        conf(suf+' um clique: interpreta, autoriza e verifica',pg.evaluate('CHAMADAS')==['apiInterpretar','apiAutorizar','apiVerificar'] and st(pg)=='aguardando pagamento')
        conf(suf+' Pix visível e pedido oculto',pg.is_visible('#pagar') and pg.is_visible('#pixqrimg') and not pg.is_visible('#criar'))
        conf(suf+' sem rolagem lateral',pg.evaluate('document.documentElement.scrollWidth')==larg)
        pg.screenshot(path=f't_pix_{suf}.png',full_page=True)
        pg.click('#pagar'); pg.wait_for_function("document.querySelector('#aviso').className!=='ocupado'")
        conf(suf+' pagamento conclui',st(pg)=='comprada (simulada)' and not pg.is_visible('#pagar') and pg.is_visible('#criar'))
        pg.screenshot(path=f't_fim_{suf}.png',full_page=True); pg.close()
    pg=abrir()
    interpretar(pg,dict(COMPLETO,data_ida=None,data_volta=None))
    conf('faltam datas: nada autorizado',pg.evaluate('CHAMADAS')[0:2]!=['apiInterpretar','apiAutorizar'] and 'apiAutorizar' not in pg.evaluate('CHAMADAS') and st(pg)=='rascunho' and pg.is_visible('#data_ida') and 'data de ida' in pg.inner_text('#aviso'))
    pg.screenshot(path='t_falta.png',full_page=True)
    pg.fill('#data_ida','2027-01-15'); pg.fill('#data_volta','2027-01-18'); pg.click('#autorizar'); pg.wait_for_function("document.querySelector('#aviso').className!=='ocupado'")
    conf('completa à mão e busca',st(pg)=='aguardando pagamento'); pg.close()
    pg=abrir()
    interpretar(pg,dict(COMPLETO,data_ida='2026-01-15'))
    conf('data passada é recusada',st(pg)=='rascunho' and 'já passou' in pg.inner_text('#aviso') and pg.is_visible('#data_ida')); pg.close()
    pg=abrir()
    interpretar(pg,dict(COMPLETO,ida_de=None,ida_ate=None,volta_de=None,volta_ate=None,validade_dias=None,voo_direto=None,bagagem_mao=None))
    o=pg.evaluate('T.api.apiEstado().ordem')
    conf('padrões: qualquer horário e 7 dias',(o['ida_de'],o['ida_ate'],o['volta_ate'],o['validade_dias'],o['voo_direto'])==('00:00','23:59','23:59','7','nao') and 'qualquer horário' in pg.inner_text('#c_idah')); pg.close()
    pg=abrir(preco=900)
    interpretar(pg,COMPLETO)
    conf('sem oferta: fica monitorando',st(pg)=='ativa' and 'continua monitorando' in pg.inner_text('#aviso') and pg.is_visible('#verificar') and not pg.is_visible('#criar') and not pg.is_visible('#pixbox'))
    pg.screenshot(path='t_ativa.png',full_page=True)
    pg.click('#cancelar'); pg.wait_for_function("document.querySelector('#aviso').className!=='ocupado'")
    conf('cancelar volta ao pedido',st(pg)=='cancelada' and pg.is_visible('#criar')); pg.close()
    nav.close()
conf('sem erros de script: '+str(erros),not erros); print(sum(res),'de',len(res))
