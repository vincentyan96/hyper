#!/usr/bin/env bash
# Publish web/public/logos for the cloud runs, encrypted (the logos are trademarks and the repo is
# public). Run on the Mac after changing a logo; needs secrets/seed-key.txt and a signed-in gh.
set -euo pipefail
cd "$(dirname "$0")"
OUT=logs/logos.tar.gz.enc   # logs/ is not in git
COPYFILE_DISABLE=1 tar -cz web/public/logos |
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -pass file:secrets/seed-key.txt -out "$OUT"
gh release view site-assets >/dev/null 2>&1 ||
  gh release create site-assets --title "site assets" --notes "Encrypted build assets for the update workflow." --target hyper-update
gh release upload site-assets "$OUT" --clobber
