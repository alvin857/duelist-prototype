#!/usr/bin/env bash
# Update the game server on the VM (v17): pull, install, rebuild the website, restart.
#   cd ~/duelist-prototype && ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
npm install --no-audit --no-fund
npm run build
sudo systemctl restart duelist
sleep 2
curl -fsS localhost:8788/api/config && echo && echo "Deployed $(git log --oneline -1)"
