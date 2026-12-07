# k.AI.ros: IA que compra na hora certa

Protótipo acadêmico da disciplina **Inteligência Artificial para Negócios** (pós-graduação FAE).

**Grupo:** João Gilberto Muraro, Gustavo Rangel, Rafael Marcovicz dos Santos, Emanuely Stefany e Isabella Bressane. Um agente monitora ofertas de passagens aéreas e só "compra" quando todas as regras definidas pelo usuário são atendidas. Tudo é simulado: nada é comprado, reservado ou pago.

**Princípio:** a IA interpreta o pedido; regras determinísticas decidem a compra.

## O que há aqui

| Pasta | Conteúdo |
| --- | --- |
| `apps-script/` | Código do protótipo em Google Apps Script: agente, regras, página web e Pix de teste |
| `prototipo/` | Simulador de regras com 13 cotações reais coletadas no Google Voos (30/11/2026) |
| `apresentacao/` | As quatro versões da apresentação (slides, sem bordas e duas narradas por vozes de IA: Kokoro e ElevenLabs) |
| `testes/` | Testes automatizados que rodam o código real com todas as APIs simuladas |

## Como abrir no Codespaces

1. Na página do repositório, clique em **Code → Codespaces → Create codespace**.
2. Aguarde a instalação (alguns minutos na primeira vez). Um servidor local abre na porta 8000.
3. Pela aba **Ports**, abra a porta 8000 e navegue até `apresentacao/` ou `prototipo/`.

## Como rodar os testes

```bash
cd testes
node testar_pix.js     # fluxo completo com Pix de teste (14 verificações)
node testar_gas.js     # agente, gatilho e regras
node testar_ia.js      # tratamento de erros da API de linguagem
python testar_tela.py  # ponta a ponta na página, em navegador sem interface (15 verificações)
```

Os testes não fazem nenhuma chamada externa: Google Sheets, SerpApi, Claude e AbacatePay são substituídos por respostas simuladas.

## Chaves de API

**Nenhuma chave está neste repositório.** No Apps Script, elas ficam em *Configurações do projeto → Propriedades do script*, fora do código:

| Propriedade | Serviço | Uso |
| --- | --- | --- |
| `SERPAPI_KEY` | SerpApi | Cotações do Google Voos |
| `ANTHROPIC_API_KEY` | Claude API | Interpretar o pedido em linguagem natural |
| `ABACATEPAY_API_KEY` | AbacatePay | Pix em modo de teste (o código recusa chaves que não sejam de teste, `abc_dev_`) |

Para rodar o protótipo de verdade, crie um projeto no Apps Script, copie os arquivos de `apps-script/`, cadastre as suas próprias chaves e publique como aplicativo da Web.

## Limites conhecidos

- O pagamento é sempre simulado. Uma compra autônoma real exigiria autorização prévia de pagamento (por exemplo, cartão tokenizado), ainda a validar.
- Não há garantia de menor preço futuro: o agente cumpre o que o usuário autorizou.
- As cotações do simulador são uma fotografia de 30/11/2026 e podem não estar mais disponíveis.
