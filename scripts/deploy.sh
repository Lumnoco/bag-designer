#!/bin/zsh
# Manual fallback deploy to Vercel production (project "dimension-gen", https://dimension-gen.vercel.app).
# Normally a push to main deploys through Vercel's GitHub connection; Vercel blocks a commit whose
# author email isn't on the GitHub account, so commits use the account's no-reply address. Before that connection,
# Vercel blocked CLI deploys carrying this repo's git commit info (the commit author wasn't allowed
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
