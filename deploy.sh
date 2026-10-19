#!/usr/bin/env bash
# Deploy the static site (web/out) to Vercel, always to the same project "hyper".
# Usage: ./deploy.sh   (run `npm run build` in web/ first)
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
: "${VERCEL_TOKEN:?VERCEL_TOKEN missing in .env}"
test -f web/out/index.html || { echo "web/out is empty: run npm run build in web/ first" >&2; exit 1; }
mkdir -p deploy/hyper
# keep deploy/hyper/.vercel (the project link) so every deploy goes to the same URL
rsync -a --delete --exclude .vercel web/out/ deploy/hyper/
# one tgz upload instead of hundreds of files: the free plan allows 5,000 file uploads a day
npx -y vercel@62.2.0 deploy deploy/hyper --prod --yes --archive=tgz --token "$VERCEL_TOKEN"
