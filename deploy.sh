#!/usr/bin/env bash
# Deploy the static site (web/out) and the functions in server/api to Vercel, always to the
# same project "hyper".
# Usage: ./deploy.sh   (run `npm run build` in web/ first)
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
: "${VERCEL_TOKEN:?VERCEL_TOKEN missing in .env}"
test -f web/out/index.html || { echo "web/out is empty: run npm run build in web/ first" >&2; exit 1; }
mkdir -p deploy/hyper
# keep deploy/hyper/.vercel (the project link) so every deploy goes to the same URL
rsync -a --delete --exclude .vercel web/out/ deploy/hyper/
# the screenshot recognition function (server/api) goes up with the static files
rsync -a --exclude node_modules --exclude tsconfig.json server/ deploy/hyper/
# the function's API key lives in the Vercel project settings; add it once from .env (read from stdin)
if [ -n "${ANTHROPIC_API_KEY:-}" ] && [ -d deploy/hyper/.vercel ] &&
   ! (cd deploy/hyper && npx -y vercel@62.2.0 env ls production --token "$VERCEL_TOKEN" 2>/dev/null | grep -q ANTHROPIC_API_KEY); then
  (cd deploy/hyper && printf '%s' "$ANTHROPIC_API_KEY" | npx -y vercel@62.2.0 env add ANTHROPIC_API_KEY production --token "$VERCEL_TOKEN")
fi
# one tgz upload instead of hundreds of files: the free plan allows 5,000 file uploads a day
npx -y vercel@62.2.0 deploy deploy/hyper --prod --yes --archive=tgz --token "$VERCEL_TOKEN"
