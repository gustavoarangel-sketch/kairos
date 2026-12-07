/**
 * IA que compra na hora certa: monitor de passagens (protótipo acadêmico).
 * Consulta o Google Voos pela SerpApi, aplica as regras da ordem e SIMULA a compra,
 * com um Pix em ambiente de teste (Pix.gs). Nada é reservado e nenhum dinheiro é movimentado.
 *
 * Chave da API: Configurações do projeto > Propriedades do script > SERPAPI_KEY.
 */
const LIMITE_MENSAL = 230;   // margem sobre a cota gratuita da SerpApi
const MAX_IDAS = 2;          // quantos voos de ida têm a volta consultada
const INTERVALO_HORAS = 12;  // valores aceitos pelo Apps Script: 1, 2, 4, 6, 8, 12

const ORDEM_PADRAO = [
  ['origem', 'CWB'], ['destino', 'CGH,GRU,VCP'],
  ['data_ida', '2027-01-15'], ['data_volta', '2027-01-18'],
  ['ida_de', '06:00'], ['ida_ate', '10:00'],
  ['volta_de', '17:00'], ['volta_ate', '22:00'],
  ['preco_maximo', '800'], ['voo_direto', 'sim'], ['bagagem_mao', 'sim'],
  ['validade_dias', '7'], ['status', 'rascunho'], ['vence_em', '']
];
const CABECALHO = ['Data/hora', 'Ida', 'Volta', 'Vendedor', 'Total (R$)', 'Decisão', 'Motivo'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Compra na hora certa')
    .addItem('1. Configurar planilha', 'configurar')
    .addItem('2. Autorizar ordem', 'autorizarOrdem')
    .addItem('3. Verificar agora', 'verificar')
    .addItem('4. Simular pagamento do Pix de teste', 'simularPagamento')
    .addItem('Cancelar ordem', 'cancelarOrdem')
    .addToUi();
}

/** Funciona na planilha, no gatilho e na página web. */
function planilha_() {
  const ativa = SpreadsheetApp.getActive();
  if (ativa) return ativa;
  const id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
  if (!id) throw new Error('Na planilha, rode "Configurar planilha" primeiro.');
  return SpreadsheetApp.openById(id);
}

function configurar() {
  const ss = planilha_();
  PropertiesService.getScriptProperties().setProperty('PLANILHA_ID', ss.getId());
  if (!ss.getSheetByName('Ordem')) {
    const aba = ss.insertSheet('Ordem');
    const faixa = aba.getRange(1, 1, ORDEM_PADRAO.length, 2);
    faixa.setNumberFormat('@').setValues(ORDEM_PADRAO);
    aba.autoResizeColumns(1, 2);
  }
  if (!ss.getSheetByName('Log')) {
    const log = ss.insertSheet('Log');
    log.appendRow(CABECALHO);
    log.setFrozenRows(1);
  }
}

function lerOrdem_() {
  const aba = planilha_().getSheetByName('Ordem');
  if (!aba) throw new Error('Rode "Configurar planilha" primeiro.');
  const o = {};
  aba.getDataRange().getDisplayValues().forEach(l => o[l[0]] = String(l[1]).trim());
  ['ida_de', 'ida_ate', 'volta_de', 'volta_ate'].forEach(k => o[k] = o[k].padStart(5, '0'));
  o.max = Number(o.preco_maximo.replace(',', '.'));
  o.destinos = o.destino.split(',').map(s => s.trim());
  return o;
}

function gravar_(campo, valor) {
  const aba = planilha_().getSheetByName('Ordem');
  const linha = aba.getDataRange().getDisplayValues().findIndex(l => l[0] === campo) + 1;
  if (linha) aba.getRange(linha, 2).setNumberFormat('@').setValue(valor);
}

function autorizarOrdem() {
  const o = lerOrdem_();
  if (o.status === 'aguardando pagamento') throw new Error('Há um Pix de teste em aberto. Pague ou cancele a ordem antes.');
  const dias = Number(o.validade_dias);
  if (!(o.max > 0) || !(dias >= 1)) throw new Error('Revise preco_maximo e validade_dias.');
  chavePix_(); // recusa chave de produção antes de começar a monitorar
  limparPix_();
  gravar_('vence_em', new Date(Date.now() + dias * 86400000).toISOString());
  gravar_('status', 'ativa');
  pararGatilho_();
  ScriptApp.newTrigger('verificar').timeBased().everyHours(INTERVALO_HORAS).create();
}

function cancelarOrdem() {
  gravar_('status', 'cancelada');
  pararGatilho_();
  limparPix_();
}

function pararGatilho_() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'verificar')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function serpapi_(params) {
  const props = PropertiesService.getScriptProperties();
  const chave = props.getProperty('SERPAPI_KEY');
  if (!chave) throw new Error('Cadastre SERPAPI_KEY nas propriedades do script.');
  const contador = 'USO_' + new Date().toISOString().slice(0, 7);
  const uso = Number(props.getProperty(contador) || 0);
  if (uso >= LIMITE_MENSAL) throw new Error('Limite mensal de consultas atingido.');

  const todos = Object.assign({ engine: 'google_flights' }, params, { api_key: chave });
  const query = Object.keys(todos).map(k => k + '=' + encodeURIComponent(todos[k])).join('&');
  let resposta;
  try {
    resposta = UrlFetchApp.fetch('https://serpapi.com/search.json?' + query, { muteHttpExceptions: true });
  } catch (e) {
    throw new Error('Falha de rede ao consultar a SerpApi.'); // não registra a URL, que contém a chave
  }
  props.setProperty(contador, String(uso + 1));
  const dados = JSON.parse(resposta.getContentText());
  if (/hasn't returned any results/i.test(dados.error || '')) return {};
  if (resposta.getResponseCode() !== 200 || dados.error) {
    throw new Error('SerpApi: ' + (dados.error || resposta.getResponseCode()));
  }
  return dados;
}

const voos_ = d => (d.best_flights || []).concat(d.other_flights || []);
const hora_ = t => String(t).slice(11, 16);
const descreve_ = v => {
  const a = v.flights[0], b = v.flights[v.flights.length - 1];
  return a.airline + ' ' + a.flight_number + ' ' + a.departure_airport.id + '-' + b.arrival_airport.id + ' ' +
    a.departure_airport.time + (v.flights.length > 1 ? ' (com conexão)' : '');
};

/** Lista as regras que o trecho NÃO atende (vazia = aprovado). */
function falhasTrecho_(o, v, ida) {
  const a = v.flights[0], b = v.flights[v.flights.length - 1];
  const de = a.departure_airport.id, para = b.arrival_airport.id;
  const h = hora_(a.departure_airport.time);
  const falhas = [];
  if (ida ? (de !== o.origem || !o.destinos.includes(para)) : (!o.destinos.includes(de) || para !== o.origem)) falhas.push('rota');
  if (a.departure_airport.time.slice(0, 10) !== (ida ? o.data_ida : o.data_volta)) falhas.push('data');
  if (h < (ida ? o.ida_de : o.volta_de) || h > (ida ? o.ida_ate : o.volta_ate)) falhas.push('horário');
  if (o.voo_direto === 'sim' && v.flights.length > 1) falhas.push('voo direto');
  if (!(v.price <= o.max)) falhas.push('preço');
  return falhas;
}

/** true = incluída, false = não incluída, null = não foi possível confirmar. */
function bagagem_(textos) {
  const t = textos.join(' | ').toLowerCase();
  if (/no (free )?carry-on|carry-on[^|]*(fee|r\$|\$)/.test(t)) return false;
  if (/free carry-on|carry-on( bag)? included/.test(t)) return true;
  return null;
}

/** Vendedores do par escolhido, do mais barato ao mais caro. */
function opcoes_(base, token, semCache) {
  const params = Object.assign({}, base, { booking_token: token, hl: 'en' });
  if (semCache) params.no_cache = true;
  const d = serpapi_(params);
  const geral = (d.baggage_prices && d.baggage_prices.together) || [];
  return (d.booking_options || [])
    .filter(x => x.together && x.together.price > 0)
    .map(x => {
      const textos = geral.concat(x.together.baggage_prices || []);
      return { vendedor: x.together.book_with, total: x.together.price, bagagem: bagagem_(textos), texto: textos.join('; ') };
    })
    .sort((a, b) => a.total - b.total);
}

const opcaoOk_ = (o, x) => x.total <= o.max && (o.bagagem_mao !== 'sim' || x.bagagem === true);

function registrar_(ida, volta, vendedor, total, decisao, motivo) {
  planilha_().getSheetByName('Log')
    .appendRow([new Date(), ida, volta, vendedor, total, decisao, motivo]);
}

function verificar() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return; // evita duas execuções comprando a mesma ordem
  const diario = []; // o que foi avaliado, para a página mostrar
  const anotar = (etapa, itens) => itens.slice(0, 12).forEach(i => diario.push([etapa, String(i[0]).slice(0, 140), i[1], i[2].join(', ')]));
  try {
    const o = lerOrdem_();
    if (o.status !== 'ativa') { pararGatilho_(); return; }
    const comPix = !!chavePix_();
    if (new Date() > new Date(o.vence_em)) {
      gravar_('status', 'vencida'); pararGatilho_();
      registrar_('', '', '', '', 'Não comprou', 'Ordem vencida');
      return;
    }
    const base = {
      departure_id: o.origem, arrival_id: o.destinos.join(','),
      outbound_date: o.data_ida, return_date: o.data_volta,
      type: 1, currency: 'BRL', gl: 'br', hl: 'pt-br',
      bags: o.bagagem_mao === 'sim' ? 1 : 0, deep_search: true
    };
    if (o.voo_direto === 'sim') base.stops = 1;

    const avaliar = (lista, ida) => lista
      .map(v => ({ v: v, falhas: falhasTrecho_(o, v, ida) }))
      .sort((a, b) => a.falhas.length - b.falhas.length || a.v.price - b.v.price);
    const idasAvaliadas = avaliar(voos_(serpapi_(base)), true);
    anotar('Ida', idasAvaliadas.map(x => [descreve_(x.v), x.v.price, x.falhas]));
    const idas = idasAvaliadas.filter(x => !x.falhas.length).map(x => x.v).slice(0, MAX_IDAS);
    if (!idas.length) { registrar_('', '', '', '', 'Não comprou', 'Nenhuma ida atende às regras'); return; }

    const pares = [];
    idas.forEach(ida => {
      const voltas = avaliar(voos_(serpapi_(Object.assign({}, base, { departure_token: ida.departure_token }))), false);
      anotar('Volta', voltas.map(x => [descreve_(x.v), x.v.price, x.falhas]));
      const aprovada = voltas.find(x => !x.falhas.length);
      if (aprovada) pares.push({ ida: ida, volta: aprovada.v });
    });
    if (!pares.length) { registrar_('', '', '', '', 'Não comprou', 'Nenhuma volta atende às regras'); return; }

    const par = pares.sort((a, b) => a.volta.price - b.volta.price)[0];
    const textoIda = descreve_(par.ida), textoVolta = descreve_(par.volta);
    const opcoes = opcoes_(base, par.volta.booking_token, false);
    anotar('Vendedor', opcoes.map(x => [x.vendedor + (x.texto ? ' (' + x.texto + ')' : ''), x.total,
      [x.total > o.max ? 'preço' : '', o.bagagem_mao === 'sim' && x.bagagem !== true ? 'bagagem' : ''].filter(String)]));
    const escolha = opcoes.find(x => opcaoOk_(o, x));
    if (!escolha) {
      const m = opcoes[0];
      registrar_(textoIda, textoVolta, m ? m.vendedor : '', m ? m.total : '', 'Não comprou',
        m ? 'Preço ou bagagem não confirmados. Bagagem informada: ' + (m.texto || 'nada') : 'Sem opção de reserva');
      return;
    }
    const atual = opcoes_(base, par.volta.booking_token, true).find(x => x.vendedor === escolha.vendedor);
    if (!atual || !opcaoOk_(o, atual)) {
      registrar_(textoIda, textoVolta, escolha.vendedor, atual ? atual.total : '', 'Não comprou', 'Reprovada na revalidação');
      return;
    }
    if (lerOrdem_().status !== 'ativa') return; // cancelada durante a consulta
    const compra = { ida: textoIda, volta: textoVolta, vendedor: atual.vendedor, total: atual.total };
    if (comPix) gerarPix_(compra);
    else concluirCompra_(compra, 'Todas as regras atendidas e revalidadas (sem Pix de teste)');
  } catch (e) {
    registrar_('', '', '', '', 'Erro', e.message);
    throw e;
  } finally {
    if (diario.length) {
      let texto = JSON.stringify({ quando: new Date().toISOString(), itens: diario });
      while (texto.length > 8000 && diario.pop()) texto = JSON.stringify({ quando: new Date().toISOString(), itens: diario });
      PropertiesService.getScriptProperties().setProperty('ULTIMA', texto);
    }
    trava.releaseLock();
  }
}

function concluirCompra_(r, motivo) {
  gravar_('status', 'comprada (simulada)');
  pararGatilho_();
  registrar_(r.ida, r.volta, r.vendedor, r.total, 'Compra simulada', motivo);
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
    '[SIMULAÇÃO] Compra simulada concluída: R$ ' + r.total,
    'Protótipo acadêmico. Nada foi reservado e nenhum dinheiro foi movimentado.\n\n' + resumo_(r) + '\n\n' + motivo);
}
