#!/usr/bin/env bash
# Envia o código de apps-script/ para o Google Apps Script com o clasp.
# Uso: ./scripts/apps-script.sh login | criar | enviar | abrir
set -euo pipefail
cd "$(dirname "$0")/.."
command -v clasp >/dev/null || npm install -g @google/clasp

case "${1:-}" in
  login)
    # No Codespaces não há navegador local: o clasp mostra um link; depois de autorizar,
    # copie o endereço da página que não carregou (começa com http://localhost) e cole aqui.
    clasp login --no-localhost
    ;;
  criar)
    if [ -f .clasp.json ]; then echo "Já existe um projeto ligado (.clasp.json). Use: enviar"; exit 1; fi
    cp apps-script/appsscript.json /tmp/appsscript.json   # o clasp pode trocar o manifesto ao criar
    clasp create --type sheets --title "k.AI.ros" --rootDir apps-script
    cp /tmp/appsscript.json apps-script/appsscript.json
    clasp push --force
    echo "Pronto: planilha e script criados no seu Google Drive. Próximo passo: ./scripts/apps-script.sh abrir"
    ;;
  enviar)
    clasp push --force
    ;;
  abrir)
    clasp open-script || clasp open
    ;;
  *)
    echo "Uso: $0 login | criar | enviar | abrir"; exit 1 ;;
esac
