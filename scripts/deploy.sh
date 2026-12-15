#!/usr/bin/env bash
# Manual deploy to Vercel with a token. Use when GitHub Actions can't run.
# The normal path is: push to main -> .github/workflows/deploy.yml deploys.
#
#   npm run deploy            # production (openskate.org), only from main as pushed to GitHub
#   npm run deploy:preview    # preview URL from any branch
#
# Needs VERCEL_TOKEN (export it, or put it in .env.deploy, which git ignores).
# Claude cloud sessions on the "openskate" environment get it from the proxy.
set -euo pipefail

cd "$(dirname "$0")/.."

target="${1:-preview}"
if [ "$target" != "production" ] && [ "$target" != "preview" ]; then
  echo "usage: scripts/deploy.sh [production|preview]" >&2
  exit 2
fi

if [ -f .env.deploy ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.deploy
  set +a
fi

# Not secret: which Vercel team and project to deploy to.
: "${VERCEL_ORG_ID:=team_n9bASQfqTbj4SfKmPdaw7A33}"
: "${VERCEL_PROJECT_ID:=prj_AsyqV57ncI63LNz44ZaLT0sBTzRS}"
# In a Claude cloud session on the "openskate" environment the network proxy
# injects the real token for api.vercel.com, so a placeholder is enough.
# The CLI rejects tokens containing "-", hence no dash.
if [ -z "${VERCEL_TOKEN:-}" ] && [ -n "${HTTPS_PROXY:-}" ]; then
  VERCEL_TOKEN=proxyinjected
fi
export VERCEL_TELEMETRY_DISABLED=1

missing=()
for v in VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID; do
  [ -n "${!v:-}" ] || missing+=("$v")
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "Missing: ${missing[*]}. See DEPLOY.md." >&2
  exit 1
fi
export VERCEL_ORG_ID VERCEL_PROJECT_ID

# Production must match GitHub exactly: clean tree, on main, pushed.
if [ "$target" = "production" ]; then
  if [ -n "$(git status --porcelain)" ]; then
    echo "Uncommitted changes. Commit and push to GitHub first." >&2
    exit 1
  fi
  branch=$(git rev-parse --abbrev-ref HEAD)
  if [ "$branch" != "main" ]; then
    echo "Production deploys only from main (you are on $branch)." >&2
    exit 1
  fi
  git fetch --quiet origin main
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
    echo "Local main differs from GitHub. Push or pull first, so the live site matches GitHub." >&2
    exit 1
  fi
fi

echo "Checks: lint, types, tests"
npm run lint
npx tsc --noEmit
npm test

vercel() { npx --yes vercel@latest "$@" --token="$VERCEL_TOKEN"; }

flag=""
[ "$target" = "production" ] && flag="--prod"

vercel pull --yes --environment="$target"
vercel build $flag
url=$(vercel deploy --prebuilt $flag)
echo "Deployed ($target): $url"
