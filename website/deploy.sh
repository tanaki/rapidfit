#!/usr/bin/env bash
# Deploy website files to the FTP server.
# Requires: curl (built-in macOS), credentials configured via setup-deploy.sh

set -euo pipefail

CONFIG_FILE="$HOME/.config/rapidfit-deploy/ftp.conf"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# ── Files to deploy (relative to this script) ──────────────────────────────
FILES=(
  index.html
  favicon.svg
  screenshot-annotation.png
  screenshot-report.png
  send-bug.php
  track.php
  config.php
  mentions-legales.html
)

# ── Load credentials ────────────────────────────────────────────────────────
if [[ ! -f "$CONFIG_FILE" ]]; then
  echo "✗ Credentials manquants. Lance d'abord : ./setup-deploy.sh" >&2
  exit 1
fi

source "$CONFIG_FILE"
FTP_HOST=$(printf '%s' "$HOST" | base64 --decode)
FTP_USER=$(printf '%s' "$USER" | base64 --decode)
FTP_PASS=$(printf '%s' "$PASS" | base64 --decode)
FTP_PATH=$(printf '%s' "$RPATH" | base64 --decode)

# Normalize remote path (trailing slash)
FTP_PATH="${FTP_PATH%/}/"

echo "=== Déploiement RapidFit → ftp://$FTP_HOST$FTP_PATH ==="

for file in "${FILES[@]}"; do
  local_path="$SCRIPT_DIR/$file"
  if [[ ! -f "$local_path" ]]; then
    echo "  ⚠ Fichier introuvable, ignoré : $file"
    continue
  fi
  printf "  ↑ %-32s" "$file"
  curl --silent --show-error \
    --ftp-create-dirs \
    --user "$FTP_USER:$FTP_PASS" \
    --upload-file "$local_path" \
    "ftp://$FTP_HOST$FTP_PATH$file"
  echo "✓"
done

echo ""
echo "✓ Déploiement terminé."
