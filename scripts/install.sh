#!/usr/bin/env bash
set -euo pipefail

REPO="huhyge/agy-showdoc-plugin"
ASSET="agy-showdoc-plugin.zip"
TARGET_DIR="$HOME/.gemini/config/plugins/showdoc"
DOWNLOAD_URL="https://github.com/${REPO}/releases/latest/download/${ASSET}"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 18) is required on PATH." >&2
  exit 1
fi

if [ -L "$TARGET_DIR" ]; then
  echo "Error: $TARGET_DIR is a symlink. Remove it first or update via git." >&2
  exit 1
fi

TMP_ZIP="$(mktemp /tmp/agy-showdoc-plugin-XXXXXX.zip)"
trap 'rm -f "$TMP_ZIP"' EXIT

echo "Downloading $DOWNLOAD_URL ..."
curl -fsSL "$DOWNLOAD_URL" -o "$TMP_ZIP"
mkdir -p "$TARGET_DIR"
if command -v unzip >/dev/null 2>&1; then
  unzip -oq "$TMP_ZIP" -d "$TARGET_DIR"
else
  python3 -m zipfile -e "$TMP_ZIP" "$TARGET_DIR"
fi

echo "Installed to $TARGET_DIR"
echo "Refresh MCP Servers or restart Antigravity to activate."
