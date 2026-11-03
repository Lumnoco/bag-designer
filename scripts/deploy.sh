#!/bin/zsh
# Deploy the app to Vercel production (project "dimension-gen", https://dimension-gen.vercel.app).
# Vercel blocks deploys that carry this repo's git commit info (the commit author isn't allowed
# on the Hobby account), so this uploads a git-free copy of what .vercelignore lets through:
# index.html, css/ and js/.
set -e
cd "$(dirname "$0")/.."
if ! git diff --quiet HEAD -- index.html css js; then
  echo "index.html, css/ or js/ has uncommitted changes; commit them first." >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/.vercel"
cp -R index.html css js "$tmp/"
cp .vercel/project.json "$tmp/.vercel/"
echo "Deploying $(git rev-parse --short HEAD)…"
vercel deploy --prod --yes --cwd "$tmp"
