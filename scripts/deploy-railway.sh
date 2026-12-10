#!/usr/bin/env bash
# THE HUB, LIVE ON RAILWAY (25 Oct 2026; Thulaib: Railway, the account BB already pays for, not Vercel Pro). Project "The Hub",
# service the-hub, address https://the-hub-production-dc56.up.railway.app. ONE service: the Next server plus the Angular app in
# its public folder.
# NOTHING GOES LIVE UNCHECKED (end to end review, 10 Dec 2026). Until then this script sent whatever was on disk, with no
# test, no look at the settings, package versions picked on the day by the host, no new build stamp (installed phones never
# reloaded) and no wait to see the new copy answer. Now, in order, and any STOP leaves the live Hub exactly as it was:
#   1. the settings on Railway, read by NAME (a value is never printed): every one the server needs, DATA_MODE=supabase;
#   2. the two API suites (tenant wall, workspace contract) against this code;
#   3. a new build stamp, the app built with it;
#   4. the server's packages pinned to the exact versions those suites just ran on;
#   5. the deploy check pointed at /api/ready (secret, database, roster), so a copy that cannot let anyone in never goes live;
#   6. sent, then the live address read back until it serves the new stamp and says ready.
#   bash scripts/deploy-railway.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; export PATH="$HOME/.local/node/bin:$PATH"
OUT="$HOME/bb-systems/the-hub-live"; URL="https://the-hub-production-dc56.up.railway.app"
NEED="DATA_MODE SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY HUB_SECRET BB_ADMIN_SECRET HUB_ORIGINS HUB_STAFF"
cd "$ROOT"

echo "1. the settings on Railway (names only)"
vars="$(railway variables --service the-hub --kv 2>/dev/null)" || { echo "STOP: could not read the service's settings (railway login, railway link)"; exit 1; }
names="$(printf '%s\n' "$vars" | cut -d= -f1)"
miss=""; for n in $NEED; do printf '%s\n' "$names" | grep -qx "$n" || miss="$miss $n"; done
[ -z "$miss" ] || { echo "STOP: missing on Railway:$miss"; exit 1; }
printf '%s\n' "$vars" | grep -qx 'DATA_MODE=supabase' || { echo "STOP: DATA_MODE on Railway is not supabase"; exit 1; }
unset vars
echo "   all $(echo $NEED | wc -w | tr -d ' ') present, DATA_MODE=supabase"

echo "2. the API suites"
node scripts/tenant-wall.mjs | tail -1
node scripts/work-contract.mjs | tail -1

echo "3. stamp and build"
node scripts/stamp.mjs
STAMP="$(sed -n 's/.*"build":"\([^"]*\)".*/\1/p' apps/web/public/version.json)"
(cd apps/web && npx ng build --configuration production >/dev/null)
grep -q "\"build\":\"$STAMP\"" apps/web/dist/web/browser/version.json || { echo "STOP: the build does not carry stamp $STAMP"; exit 1; }

echo "4. the server, pinned"
mkdir -p "$OUT"
rsync -a --delete --exclude node_modules --exclude .next --exclude ".env*" --exclude sql --exclude public "$ROOT/apps/api/" "$OUT/"
node -e '
const fs = require("fs"), path = require("path"), [root, out] = process.argv.slice(1);
const pkg = JSON.parse(fs.readFileSync(path.join(out, "package.json"), "utf8"));
for (const d of Object.keys(pkg.dependencies)) {
  const f = [path.join(root, "apps/api/node_modules", d, "package.json"), path.join(root, "node_modules", d, "package.json")].find(fs.existsSync);
  if (!f) { console.error("STOP: " + d + " is not installed here, so its tested version is unknown"); process.exit(1); }
  pkg.dependencies[d] = JSON.parse(fs.readFileSync(f, "utf8")).version;
}
fs.writeFileSync(path.join(out, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
console.log("   " + Object.entries(pkg.dependencies).map(([k, v]) => k + "@" + v).join(", "));' "$ROOT" "$OUT"
rm -rf "$OUT/public" && mkdir -p "$OUT/public"
rsync -a --exclude casts "$ROOT/apps/web/dist/web/browser/" "$OUT/public/"
printf '{ "api": "%s", "bbWa": "94767412531" }\n' "$URL" > "$OUT/public/config.json"
printf '.env*\nnode_modules\n.next\n' > "$OUT/.railwayignore"

echo "5. the deploy check"
printf '{ "$schema": "https://railway.app/railway.schema.json", "deploy": { "healthcheckPath": "/api/ready", "healthcheckTimeout": 180, "restartPolicyType": "ON_FAILURE" } }\n' > "$OUT/railway.json"

echo "6. sent; reading the live address back"
(cd "$OUT" && railway up --service the-hub --ci)
for i in $(seq 1 60); do
  live="$(curl -s -m 10 "$URL/version.json?t=$(date +%s)" | sed -n 's/.*"build":"\([^"]*\)".*/\1/p' || true)"
  ready="$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$URL/api/ready" || true)"
  if [ "$live" = "$STAMP" ] && [ "$ready" = "200" ]; then echo "LIVE: $URL serves build $STAMP and is ready"; exit 0; fi
  sleep 10
done
echo "FAIL: after ten minutes $URL serves build '${live:-nothing}' (wanted $STAMP), ready answered $ready. Railway keeps the last copy that passed its check; read the deploy log."
exit 1
