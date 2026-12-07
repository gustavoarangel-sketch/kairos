/**
 * Página web do monitor. Implante com "Executar como: eu" e "Quem pode acessar: somente eu",
 * porque quem acessa a página gasta a cota das APIs e altera a ordem.
 */
const MODELO_CLAUDE = 'claude-haiku-5-5';
const CAMPOS = ['origem', 'destino', 'data_ida', 'data_volta', 'ida_de', 'ida_ate', 'volta_de', 'volta_ate',
  'preco_maximo', 'voo_direto', 'bagagem_mao', 'validade_dias'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('k.AI.ros: IA que compra na hora certa')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Se o prazo do Pix passou sem clique, encerra a ordem ao abrir ou atualizar a página. */
function conferirVencimentoPix_() {
  const pix = lerPix_();
  if (!pix || pix.pago || new Date() <= new Date(pix.venceEm)) return;
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return;
  try {
    if (lerOrdem_().status === 'aguardando pagamento') expirarPix_(pix);
  } finally {
    trava.releaseLock();
  }
}

function modoPix_() {
  try { return chavePix_() ? 'teste' : 'desligado'; } catch (e) { return 'chave recusada'; }
}

/** Data de hoje no horário de Brasília (AAAA-MM-DD). */
function hoje_() { return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10); }

function apiEstado() {
  conferirVencimentoPix_();
  const props = PropertiesService.getScriptProperties();
  const o = lerOrdem_();
  const pix = lerPix_();
  if (pix && !pix.pago) pix.qr = CacheService.getScriptCache().get('PIX_QR');
  const ordem = {};
  CAMPOS.forEach(c => ordem[c] = o[c]);
  const linhas = planilha_().getSheetByName('Log').getDataRange().getDisplayValues().slice(1);
  return {
    ordem: ordem, status: o.status, venceEm: o.vence_em,
    uso: Number(props.getProperty('USO_' + new Date().toISOString().slice(0, 7)) || 0), limite: LIMITE_MENSAL,
    temSerp: !!props.getProperty('SERPAPI_KEY'), temIA: !!props.getProperty('ANTHROPIC_API_KEY'),
    modoPix: modoPix_(), pix: pix,
    log: linhas.slice(-15).reverse(),
    ultima: JSON.parse(props.getProperty('ULTIMA') || 'null')
  };
}

function apiAutorizar(c) {
  const atual = lerOrdem_().status;
  if (atual === 'ativa' || atual === 'aguardando pagamento') {
    throw new Error('Já existe uma ordem em andamento. Cancele antes de criar outra.');
  }
  const exige = (ok, msg) => { if (!ok) throw new Error(msg); };
  const data = /^\d{4}-\d{2}-\d{2}$/, hora = /^\d{2}:\d{2}$/;
  exige(/^[A-Z]{3}$/.test(c.origem), 'Origem: use o código do aeroporto, como CWB.');
  exige(/^[A-Z]{3}(,[A-Z]{3})*$/.test(c.destino), 'Destino: use códigos separados por vírgula, como CGH,GRU.');
  exige(data.test(c.data_ida) && data.test(c.data_volta) && c.data_volta >= c.data_ida, 'Revise as datas.');
  exige(['ida_de', 'ida_ate', 'volta_de', 'volta_ate'].every(k => hora.test(c[k])), 'Preencha os horários.');
  exige(Number(c.preco_maximo) > 0 && Number(c.validade_dias) >= 1, 'Preço e validade precisam ser maiores que zero.');
  exige(c.data_ida >= hoje_(), 'A data de ida já passou. Revise as datas.');
  CAMPOS.forEach(k => gravar_(k, String(c[k])));
  PropertiesService.getScriptProperties().deleteProperty('ULTIMA');
  autorizarOrdem();
  return apiEstado();
}

function apiCancelar() { cancelarOrdem(); return apiEstado(); }

function apiSimularPagamento() { simularPagamento(); return apiEstado(); }

function apiVerificar() {
  if (lerOrdem_().status !== 'ativa') throw new Error('Autorize uma ordem antes de verificar.');
  verificar();
  return apiEstado();
}

/** A IA só interpreta o texto. Quem decide a compra são as regras em Code.gs. */
function apiInterpretar(texto) {
  const chave = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');
  if (!chave) throw new Error('Cadastre ANTHROPIC_API_KEY nas propriedades do script ou preencha os campos.');
  const pedido = 'Extraia os critérios de uma ordem de compra de passagem. Hoje é ' +
    hoje_() + '. Responda só um objeto JSON com as chaves: ' + CAMPOS.join(', ') +
    '. origem é um código IATA; destino são códigos IATA separados por vírgula (São Paulo = CGH,GRU,VCP). ' +
    'Datas AAAA-MM-DD, horas HH:MM, preco_maximo e validade_dias numéricos, voo_direto e bagagem_mao "sim" ou "nao". ' +
    'Use null no que o pedido não informar. Não invente. Só preencha data_ida e data_volta se o pedido ' +
    'indicar os dias exatos; em períodos vagos, como "uma semana em maio", use null nas duas. Pedido: ' + JSON.stringify(String(texto).slice(0, 1000));
  const opcoes = {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: MODELO_CLAUDE, max_tokens: 4000, messages: [{ role: 'user', content: pedido }] })
  };
  let r, codigo;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', opcoes);
    codigo = r.getResponseCode();
    if (codigo !== 429 && codigo < 500) break;          // só repete em sobrecarga ou erro do servidor
    if (tentativa < 2) Utilities.sleep(2000 * (tentativa + 1));
  }
  let d = {};
  try { d = JSON.parse(r.getContentText()); } catch (e) { /* resposta sem JSON */ }
  if (codigo !== 200) throw new Error('Claude: ' + ((d.error && d.error.message) || codigo));
  const saida = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const json = saida.match(/\{[\s\S]*\}/);
  if (!json) throw new Error('Claude não devolveu os critérios. Tente de novo ou preencha os campos.');
  return JSON.parse(json[0]);
}
