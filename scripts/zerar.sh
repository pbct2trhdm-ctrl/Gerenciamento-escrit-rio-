#!/bin/bash
#
# Zera o conteúdo do sistema para recomeçar o cadastro: faz um backup
# completo, pede confirmação por escrito e apaga clientes, processos, prazos,
# publicações, agenda, financeiro e anexos internos. Mantém as configurações
# (WhatsApp, DJEN, pasta do OneDrive, DataJud, feriados locais) e não mexe
# nas pastas do OneDrive.
#
# Uso: npm run zerar

set -euo pipefail
cd "$(dirname "$0")/.."

cat <<'AVISO'

ATENÇÃO: isto apaga TODO o conteúdo do sistema:
  clientes, processos, prazos, andamentos, publicações, agenda,
  cronogramas, atualizações ao cliente, financeiro e anexos internos.
Ficam: as configurações (WhatsApp, DJEN, OneDrive, DataJud, feriados).
As pastas dos clientes no OneDrive NÃO são apagadas.
Antes de apagar, um backup completo é feito (dá para voltar atrás).

AVISO
read -r -p "Para continuar, digite APAGAR TUDO e tecle Enter: " resposta
if [[ "$resposta" != "APAGAR TUDO" ]]; then
  echo "Nada foi apagado."
  exit 1
fi

echo
echo "• Conferindo se o banco de dados está na versão atual…"
npx prisma migrate deploy >/dev/null

echo "• Fazendo o backup antes de apagar…"
set +e
node scripts/backup.mjs
codigo=$?
set -e
# 0 = backup completo; 2 = backup local feito, mas a cópia no OneDrive falhou.
if [[ $codigo -ne 0 && $codigo -ne 2 ]]; then
  echo "O backup falhou — por segurança, nada foi apagado." >&2
  exit 1
fi

PLIST="$HOME/Library/LaunchAgents/com.pastanamota.app.plist"
SERVICO=0

# Religa o sistema ao sair, mesmo se algo der errado no meio.
religar() {
  if [[ $SERVICO -eq 1 ]]; then
    echo "• Ligando o sistema de novo…"
    launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || true
    for _ in $(seq 1 30); do
      if curl -fsS -o /dev/null http://localhost:3000 2>/dev/null; then break; fi
      sleep 2
    done
  fi
}
trap religar EXIT

if [[ "$(uname)" == "Darwin" && -f "$PLIST" ]]; then
  SERVICO=1
  echo "• Parando o sistema durante a limpeza…"
  launchctl bootout "gui/$(id -u)/com.pastanamota.app" 2>/dev/null || true
  sleep 2
fi

echo "• Apagando o conteúdo…"
node scripts/zerar-dados.mjs

cat <<'FIM'

Pronto! O sistema está vazio e com as configurações mantidas.
Para trazer as publicações do DJEN de volta: Publicações → ⋯ → Importar histórico.
Se precisar voltar atrás, o backup feito agora está na pasta backups/ do projeto
(e no OneDrive, se configurado) — me chame que eu explico como restaurar.
FIM
