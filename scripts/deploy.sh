#!/usr/bin/env bash
# Pulls the latest code, installs dependencies and builds the web app.
# Restart the server afterwards (e.g. `sudo systemctl restart home-server`).
set -euo pipefail

cd "$(dirname "$0")/.."

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
# shellcheck source=/dev/null
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" && nvm install >/dev/null && nvm use >/dev/null

git pull --ff-only
npm ci
npm test
npm run build

echo "Deployed $(git rev-parse --short HEAD). Restart the server to pick up changes."
