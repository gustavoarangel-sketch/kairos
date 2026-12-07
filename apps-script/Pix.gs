/**
 * Pagamento por Pix em AMBIENTE DE TESTE (AbacatePay, API v2). Nenhum dinheiro é movimentado.
 * Documentação: https://docs.abacatepay.com/pages/transparents/create
 *
 * Chave: Configurações do projeto > Propriedades do script > ABACATEPAY_API_KEY.
 * Só são aceitas chaves de teste (abc_dev_). Sem a chave, o monitor encerra a ordem sem Pix.
 */
const PIX_VALIDADE_MIN = 60;
const PIX_URL = 'https://api.abacatepay.com/v2/transparents/';

/** Devolve a chave de teste, '' se não houver, e recusa qualquer outro tipo de chave. */
function chavePix_() {
  const chave = (PropertiesService.getScriptProperties().getProperty('ABACATEPAY_API_KEY') || '').trim();
  if (chave && chave.indexOf('abc_dev_') !== 0) {
    throw new Error('ABACATEPAY_API_KEY não é uma chave de teste (abc_dev_). O protótipo não usa chaves de produção.');
  }
  return chave;
}

function abacate_(metodo, caminho, corpo) {
  const chave = chavePix_();
  if (!chave) throw new Error('Cadastre ABACATEPAY_API_KEY (chave de teste) nas propriedades do script.');
  const opcoes = { method: metodo, headers: { Authorization: 'Bearer ' + chave }, muteHttpExceptions: true };
  if (corpo) { opcoes.contentType = 'application/json'; opcoes.payload = JSON.stringify(corpo); }
  const r = UrlFetchApp.fetch(PIX_URL + caminho, opcoes);
  const codigo = r.getResponseCode();
  let d = {};
  try { d = JSON.parse(r.getContentText()); } catch (e) { /* resposta sem JSON */ }
  if (codigo < 200 || codigo >= 300 || d.error || !d.data) {
    const detalhe = d.error && (d.error.message || d.error);
    throw new Error('AbacatePay: ' + (detalhe ? (typeof detalhe === 'string' ? detalhe : JSON.stringify(detalhe)) : codigo));
  }
  return d.data;
}

function lerPix_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('PIX') || 'null');
}

function salvarPix_(pix) {
  PropertiesService.getScriptProperties().setProperty('PIX', JSON.stringify(pix));
}

function limparPix_() {
  PropertiesService.getScriptProperties().deleteProperty('PIX');
  CacheService.getScriptCache().remove('PIX_QR');
}

const resumo_ = r => 'Ida: ' + r.ida + '\nVolta: ' + r.volta + '\nVendedor: ' + r.vendedor + '\nTotal: R$ ' + r.total;

/** Chamada por verificar() depois que a oferta passa nas regras e na revalidação. */
function gerarPix_(r) {
  const d = abacate_('post', 'create', {
    method: 'PIX',
    data: {
      amount: Math.round(r.total * 100), // em centavos
      expiresIn: PIX_VALIDADE_MIN * 60,
      description: 'TESTE academico - passagem simulada'
    }
  });
  if (d.devMode !== true) throw new Error('A cobrança não veio marcada como teste. Nada foi exibido.');
  if (lerOrdem_().status !== 'ativa') return; // cancelada enquanto o Pix era criado

  salvarPix_({
    id: d.id, ida: r.ida, volta: r.volta, vendedor: r.vendedor, total: r.total, copia: d.brCode,
    venceEm: d.expiresAt || new Date(Date.now() + PIX_VALIDADE_MIN * 60000).toISOString(), pago: false
  });
  // A imagem do QR pode passar do limite de uma propriedade do script, por isso vai para o cache.
  if (d.brCodeBase64) CacheService.getScriptCache().put('PIX_QR', d.brCodeBase64, PIX_VALIDADE_MIN * 60);
  gravar_('status', 'aguardando pagamento');
  pararGatilho_();
  registrar_(r.ida, r.volta, r.vendedor, r.total, 'Aguardando pagamento', 'Regras atendidas e revalidadas. Pix de teste ' + d.id);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
    '[SIMULAÇÃO] Pix de teste gerado: R$ ' + r.total,
    'Protótipo acadêmico. Não há nada real a pagar.\n\n' + resumo_(r) +
    '\n\nAbra a página do protótipo e clique em "Simular pagamento" em até ' + PIX_VALIDADE_MIN + ' minutos.');
}

/** Encerra a ordem cujo Pix venceu sem pagamento. Não consulta a API. */
function expirarPix_(pix) {
  gravar_('status', 'pix expirado');
  registrar_(pix.ida, pix.volta, pix.vendedor, pix.total, 'Não comprou', 'Pix de teste expirou sem pagamento');
  limparPix_();
}

/** Botão "Simular pagamento": só conclui a compra quando a API confirma o status PAID. */
function simularPagamento() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(5000)) throw new Error('Há outra operação em andamento. Tente de novo.');
  try {
    const pix = lerPix_();
    if (lerOrdem_().status !== 'aguardando pagamento' || !pix) {
      throw new Error('Não há Pix de teste aguardando pagamento.');
    }
    const id = '?id=' + encodeURIComponent(pix.id);
    const consultar = () => abacate_('get', 'check' + id).status;

    let status = consultar();
    if (status === 'PENDING') {
      if (new Date() > new Date(pix.venceEm)) { expirarPix_(pix); return; }
      const d = abacate_('post', 'simulate-payment' + id);
      if (d.devMode === false) throw new Error('A API não indicou modo de teste. Confira a chave.');
      for (let i = 0; i < 3; i++) {
        status = consultar();
        if (status !== 'PENDING') break;
        Utilities.sleep(1500);
      }
    }
    if (status === 'EXPIRED') { expirarPix_(pix); return; }
    if (status !== 'PAID') {
      throw new Error('Pagamento ainda não confirmado (status ' + status + '). Tente de novo em instantes.');
    }
    if (lerOrdem_().status !== 'aguardando pagamento') return; // cancelada durante a consulta
    pix.pago = true;
    salvarPix_(pix);
    CacheService.getScriptCache().remove('PIX_QR');
    concluirCompra_(pix, 'Pix de teste confirmado (PAID): ' + pix.id);
  } finally {
    trava.releaseLock();
  }
}
