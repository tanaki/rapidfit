#!/usr/bin/env bash
# Run once to configure FTP credentials.
# Credentials are stored base64-encoded in ~/.config/rapidfit-deploy/ftp.conf
# (outside the project — never committed to git)

set -euo pipefail

CONFIG_DIR="$HOME/.config/rapidfit-deploy"
CONFIG_FILE="$CONFIG_DIR/ftp.conf"

mkdir -p "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR"

echo "=== RapidFit deploy — configuration FTP ==="
read -rp "Hôte FTP        : " FTP_HOST
read -rp "Utilisateur     : " FTP_USER
read -rsp "Mot de passe    : " FTP_PASS; echo
read -rp "Chemin distant  : " FTP_PATH

# Encode each field individually in base64 (no newlines)
{
  echo "HOST=$(printf '%s' "$FTP_HOST"  | base64)"
  echo "USER=$(printf '%s' "$FTP_USER"  | base64)"
  echo "PASS=$(printf '%s' "$FTP_PASS"  | base64)"
  echo "RPATH=$(printf '%s' "$FTP_PATH"  | base64)"
} > "$CONFIG_FILE"
chmod 600 "$CONFIG_FILE"

echo ""
echo "✓ Credentials enregistrés dans $CONFIG_FILE"
echo "  Lance ./deploy.sh pour déployer le site."
