#!/usr/bin/env bash
# Put the previous production deployment of hyper-self.vercel.app back in place (B4: fast recovery).
#   ./rollback.sh            list the recent production deployments and roll back to the one before
#                            the current one
#   ./rollback.sh <url|id>   roll back to that deployment
# Rolling back only switches which deployment the domain serves; nothing is rebuilt or deleted, and
# the next ./deploy.sh (or scheduled update) publishes the newest build again. While a rollback is
# active, Vercel stops moving the domain to new deployments until one is promoted: ./deploy.sh then
# needs `npx vercel@62.2.0 promote <url>` (printed below) to go forward again.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
: "${VERCEL_TOKEN:?VERCEL_TOKEN missing in .env}"
V="npx -y vercel@62.2.0"
cd deploy/hyper

target=${1:-}
if [ -z "$target" ]; then
  echo "Recent production deployments (newest first):"
  $V ls hyper --prod --token "$VERCEL_TOKEN" 2>/dev/null | head -12 || true
  # the second Ready production deployment is the one before the current one
  target=$($V ls hyper --prod --token "$VERCEL_TOKEN" 2>/dev/null |
    grep 'Ready' | grep -oE 'https://[^ ]+' | sed -n 2p)
  [ -n "$target" ] || { echo "No earlier production deployment found." >&2; exit 1; }
fi
echo "Rolling back to $target"
$V rollback "$target" --yes --token "$VERCEL_TOKEN"
echo "Done. To go forward again later: $V promote <deployment url> --token \$VERCEL_TOKEN"
