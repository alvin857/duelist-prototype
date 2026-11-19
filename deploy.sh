#!/usr/bin/env bash
# Update the game server on the VM: pull, install, get the website build, test it on a spare port
# (tools/site-test.mjs), and only then swap it in and restart. A failed test leaves the live site
# untouched.
#   cd ~/duelist-prototype && ./deploy.sh        builds the website here
# GitHub Actions (.github/workflows/itch.yml) builds the website on its much faster machines and
# streams it in: its SSH key is locked to this script, the command it asks for arrives as
# SSH_ORIGINAL_COMMAND="prebuilt <commit>", and stdin is a .tar.gz of the build. That build is used
# only if it was made from exactly the commit pulled here; otherwise the site is built here.
set -euo pipefail
cd "$(dirname "$0")"

# Stage 1: take in the CI build (before anything else reads stdin), pull, then run the pulled
# version of this script, so a deploy always follows the newest deploy steps.
if [ -z "${DEPLOY_STAGE:-}" ]; then
  PREBUILT='' PREBUILT_SHA=''
  if [[ "${SSH_ORIGINAL_COMMAND:-}" =~ ^prebuilt\ ([0-9a-f]{40})$ ]]; then
    PREBUILT_SHA=${BASH_REMATCH[1]}
    PREBUILT=$(mktemp)
    cat > "$PREBUILT"
  fi
  git pull --ff-only
  DEPLOY_STAGE=2 PREBUILT="$PREBUILT" PREBUILT_SHA="$PREBUILT_SHA" exec ./deploy.sh
fi

# Stage 2.
[ -n "${PREBUILT:-}" ] && trap 'rm -f "$PREBUILT"' EXIT

# Packages: only reinstalled when package.json or package-lock.json changed since the last deploy.
STAMP=$(cat package.json package-lock.json | cksum)
if [ "$(cat node_modules/.deploy-stamp 2>/dev/null)" != "$STAMP" ]; then
  npm install --no-audit --no-fund
  echo "$STAMP" > node_modules/.deploy-stamp
else
  echo "Packages unchanged: skipping npm install"
fi

rm -rf dist.new
HEAD_SHA=$(git rev-parse HEAD)
if [ -n "${PREBUILT:-}" ] && [ "$PREBUILT_SHA" = "$HEAD_SHA" ]; then
  mkdir dist.new
  tar -xzf "$PREBUILT" -C dist.new
  echo "Using the website built by GitHub Actions for ${HEAD_SHA:0:7}"
else
  [ -n "${PREBUILT:-}" ] && echo "The GitHub build is for ${PREBUILT_SHA:0:7} but main is at ${HEAD_SHA:0:7}: building here"
  npx vite build --outDir dist.new --emptyOutDir
fi

STATIC_DIR="$PWD/dist.new" TEST_PORT=8790 node tools/site-test.mjs
rm -rf dist.old && { [ -d dist ] && mv dist dist.old || true; } && mv dist.new dist
sudo systemctl restart duelist
sleep 2
curl -fsS localhost:8788/api/config && echo && echo "Deployed $(git log --oneline -1)"
