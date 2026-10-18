#!/usr/bin/env bash
# Update the game server on the VM: pull, install, build the website to the side, test it on a
# spare port (tools/site-test.mjs), and only then swap it in and restart. A failed test leaves the
# live site untouched.
#   cd ~/duelist-prototype && ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
npm install --no-audit --no-fund
rm -rf dist.new
npx vite build --outDir dist.new --emptyOutDir
STATIC_DIR="$PWD/dist.new" TEST_PORT=8790 npm run test:site
rm -rf dist.old && { [ -d dist ] && mv dist dist.old || true; } && mv dist.new dist
sudo systemctl restart duelist
sleep 2
curl -fsS localhost:8788/api/config && echo && echo "Deployed $(git log --oneline -1)"
