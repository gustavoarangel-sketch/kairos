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

Para rodar o protótipo de verdade, use a sua própria conta Google e as suas próprias chaves (passo a passo abaixo).

## Publicar no Google Apps Script pelo Codespaces

O script `scripts/apps-script.sh` usa o [clasp](https://github.com/google/clasp), a ferramenta oficial do Google, para criar uma planilha com o script e enviar o código.

1. Com a conta Google que vai hospedar o projeto, ative a **API do Google Apps Script** em https://script.google.com/home/usersettings. Contas institucionais podem ter essa opção bloqueada pelo administrador.
2. No terminal do Codespace, rode `./scripts/apps-script.sh login`. Abra o link exibido, entre com a conta e autorize. O navegador vai parar numa página de `localhost` que não carrega: copie o endereço inteiro dela e cole no terminal.
3. Rode `./scripts/apps-script.sh criar`. Uma planilha "k.AI.ros", já com o script, é criada no seu Google Drive.
4. Rode `./scripts/apps-script.sh abrir` para abrir o editor do Apps Script e então:
   - em **Configurações do projeto → Propriedades do script**, cadastre as chaves da tabela acima;
   - abra a planilha, recarregue e use **Compra na hora certa → 1. Configurar planilha**, autorizando as permissões;
   - em **Implantar → Nova implantação → App da Web**, publique a página. O manifesto já deixa o acesso restrito ao domínio da sua conta.
5. Depois de alterar o código no repositório, rode `./scripts/apps-script.sh enviar` e crie uma nova versão da implantação.

O login fica salvo apenas no seu Codespace (`~/.clasprc.json`), e o arquivo `.clasp.json`, que liga o repositório ao seu projeto, não é versionado.

## Limites conhecidos

- O pagamento é sempre simulado. Uma compra autônoma real exigiria autorização prévia de pagamento (por exemplo, cartão tokenizado), ainda a validar.
- Não há garantia de menor preço futuro: o agente cumpre o que o usuário autorizou.
- As cotações do simulador são uma fotografia de 30/11/2026 e podem não estar mais disponíveis.
