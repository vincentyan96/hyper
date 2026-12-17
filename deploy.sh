#!/usr/bin/env bash
# Deploy the static site (web/out) and the functions in server/api (screenshot recognition, LINE login) to Vercel, always to the
# same project "hyper".
# Usage: ./deploy.sh   (run `npm run build` in web/ first)
set -euo pipefail
cd "$(dirname "$0")"
set -a; [ -f .env ] && . ./.env; set +a
: "${VERCEL_TOKEN:?VERCEL_TOKEN missing in .env}"
test -f web/out/index.html || { echo "web/out is empty: run npm run build in web/ first" >&2; exit 1; }
mkdir -p deploy/hyper
# GitHub Actions has no saved project link: write it from the repository secrets
if [ ! -f deploy/hyper/.vercel/project.json ] && [ -n "${VERCEL_PROJECT_ID:-}" ]; then
  mkdir -p deploy/hyper/.vercel
  printf '{"projectId":"%s","orgId":"%s"}' "$VERCEL_PROJECT_ID" "$VERCEL_ORG_ID" > deploy/hyper/.vercel/project.json
fi
# keep deploy/hyper/.vercel (the project link) so every deploy goes to the same URL
rsync -a --delete --exclude .vercel web/out/ deploy/hyper/
# the screenshot recognition function (server/api) goes up with the static files
rsync -a --exclude node_modules --exclude tsconfig.json server/ deploy/hyper/
# the functions' keys live in the Vercel project settings; push each from .env (read from stdin)
# whenever it differs from the last one pushed, so a replaced key reaches the functions too
sync_env() { # name value
  local name=$1 value=$2 sum
  # on GitHub Actions the keys stay as last pushed from the Mac (or set in the Vercel dashboard)
  [ -z "${CI:-}" ] || return 0
  [ -n "$value" ] && [ -d deploy/hyper/.vercel ] || return 0
  sum=$(printf '%s' "$value" | shasum -a 256 | cut -c1-64)
  [ "$(cat "deploy/hyper/.vercel/env-$name.sha256" 2>/dev/null)" = "$sum" ] && return 0
  (cd deploy/hyper &&
    { npx -y vercel@62.2.0 env rm "$name" production --yes --token "$VERCEL_TOKEN" >/dev/null 2>&1 || true; } &&
    printf '%s' "$value" | npx -y vercel@62.2.0 env add "$name" production --token "$VERCEL_TOKEN") &&
    printf '%s' "$sum" > "deploy/hyper/.vercel/env-$name.sha256"
}
# keep the checksum written by the earlier single-key version of this script
[ -f deploy/hyper/.vercel/anthropic-key.sha256 ] &&
  mv deploy/hyper/.vercel/anthropic-key.sha256 deploy/hyper/.vercel/env-ANTHROPIC_API_KEY.sha256
sync_env ANTHROPIC_API_KEY "${ANTHROPIC_API_KEY:-}"
# LINE login (server/api/line-login.ts): channel ID is public, the secret and the Firebase service
# account are not; the service account JSON file stays outside git (FIREBASE_SERVICE_ACCOUNT_FILE)
sync_env LINE_CHANNEL_ID "${NEXT_PUBLIC_LINE_CHANNEL_ID:-}"
sync_env LINE_CHANNEL_SECRET "${LINE_CHANNEL_SECRET:-}"
if [ -n "${FIREBASE_SERVICE_ACCOUNT_FILE:-}" ]; then
  sync_env FIREBASE_SERVICE_ACCOUNT "$(python3 -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))))' "$FIREBASE_SERVICE_ACCOUNT_FILE")"
fi
# one tgz upload instead of hundreds of files: the free plan allows 5,000 file uploads a day
# feature switches (server/api/flags.ts): the Edge Config read connection string
[ -f secrets/edge-config.txt ] && sync_env EDGE_CONFIG "$(cat secrets/edge-config.txt)"
npx -y vercel@62.2.0 deploy deploy/hyper --prod --yes --archive=tgz --token "$VERCEL_TOKEN"
