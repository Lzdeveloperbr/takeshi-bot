#!/usr/bin/env bash
#
# Instalação completa do bot numa VPS Ubuntu/Debian (ex.: Oracle Cloud
# Always Free), com um único comando:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/Lzdeveloperbr/takeshi-bot/main/scripts/install-vps.sh)
#
# O que ele faz:
#   1. instala git, Node 22, ffmpeg e yt-dlp
#   2. baixa o bot (ou atualiza, se já existir)
#   3. pergunta o nome do bot e o seu LID de dono
#   4. conecta ao WhatsApp (você digita o número e o código no celular)
#   5. deixa o bot rodando 24h como serviço (volta sozinho se cair)

set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Lzdeveloperbr/takeshi-bot.git}"
BOT_DIR="${BOT_DIR:-$HOME/takeshi-bot}"

say() { printf '\n\033[1;36m%s\033[0m\n' "$1"; }

say "📦 Instalando o git..."
sudo apt-get update -y
sudo apt-get install -y git curl

if [ -d "$BOT_DIR/.git" ]; then
  say "🔄 Bot já existe em $BOT_DIR, atualizando (mantendo configurações e dados)..."
  BACKUP_DIR="$(mktemp -d)"
  cp "$BOT_DIR/src/config.js" "$BACKUP_DIR/config.js"
  cp -r "$BOT_DIR/database" "$BACKUP_DIR/database"

  git -C "$BOT_DIR" fetch origin main
  git -C "$BOT_DIR" reset --hard origin/main

  cp "$BACKUP_DIR/config.js" "$BOT_DIR/src/config.js"
  cp -r "$BACKUP_DIR/database/." "$BOT_DIR/database/"
  rm -rf "$BACKUP_DIR"
else
  say "⬇️  Baixando o bot em $BOT_DIR..."
  git clone "$REPO_URL" "$BOT_DIR"
fi

cd "$BOT_DIR"

CONFIG="src/config.js"

# Nome atual (numa atualização, mantém o que já estava configurado).
CURRENT_NAME=$(sed -n 's/^export const BOT_NAME = "\(.*\)";/\1/p' "$CONFIG")
if [ -z "$CURRENT_NAME" ] || [ "$CURRENT_NAME" = "Takeshi Bot" ]; then
  CURRENT_NAME="Scarlett Bot"
fi

read -r -p "Nome do bot [$CURRENT_NAME]: " BOT_NAME_INPUT || true
BOT_NAME_INPUT="${BOT_NAME_INPUT:-$CURRENT_NAME}"
# Sem aspas/barras (quebrariam o config.js); escapa "/" e "&" para o sed.
BOT_NAME_ESCAPED=$(printf '%s' "$BOT_NAME_INPUT" | tr -d '"\\`$' | sed 's/[\/&]/\\&/g')
sed -i "s/^export const BOT_NAME = .*/export const BOT_NAME = \"$BOT_NAME_ESCAPED\";/" "$CONFIG"

echo ""
echo "Seu LID de dono serve para os comandos do dono (/bc, /backup...)."
echo "Para descobrir, mande /meu-lid para o bot no WhatsApp (pode fazer depois)."
read -r -p "Seu LID (ex.: 123456789012345@lid) ou Enter para pular: " OWNER_INPUT || true
if [[ "${OWNER_INPUT:-}" =~ ^[0-9]+@lid$ ]]; then
  sed -i "s/^export const OWNER_LID = .*/export const OWNER_LID = \"$OWNER_INPUT\";/" "$CONFIG"
  echo "✅ OWNER_LID configurado."
fi

# Instala Node, ffmpeg, yt-dlp, dependências e cria o serviço.
bash scripts/setup-vps.sh

if [ ! -f "assets/auth/baileys/creds.json" ]; then
  say "📱 Agora vamos conectar ao WhatsApp"
  echo "1. Digite o número do bot quando pedir (ex.: +5511999999999)"
  echo "2. No celular do bot: WhatsApp > Aparelhos conectados > Conectar um aparelho"
  echo "   > Conectar com número de telefone, e digite o código que aparecer aqui"
  echo "3. Quando aparecer 'Bot iniciado com sucesso', aperte Ctrl + C"
  echo ""
  read -r -p "Aperte Enter para começar..." _ || true

  npm start || true

  if [ -f "assets/auth/baileys/creds.json" ]; then
    bash scripts/setup-vps.sh
  else
    echo "⚠️  Não conectou. Rode de novo o mesmo comando de instalação para tentar outra vez."
    exit 1
  fi
fi

say "🎉 Tudo pronto! O bot está ligado 24h."
echo "Ver o que o bot está fazendo:  sudo journalctl -u scarlett-bot -f"
echo "Reiniciar o bot:               sudo systemctl restart scarlett-bot"
echo "Atualizar o bot:               rode de novo o comando de instalação"
