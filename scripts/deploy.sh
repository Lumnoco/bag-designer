#!/bin/zsh
# Manual fallback deploy to Vercel production (project "dimension-gen", https://dimension-gen.vercel.app).
# Normally a push to main deploys through Vercel's GitHub connection; Vercel blocks a commit whose
# author email isn't on the GitHub account, so commits use the account's no-reply address. Before that connection,
# Vercel blocked CLI deploys carrying this repo's git commit info (the commit author wasn't allowed
# on the Hobby account), so this uploads a git-free copy of what .vercelignore lets through:
# index.html, css/, js/, and the install/offline files (manifest.webmanifest, sw.js, icons/).
set -e
cd "$(dirname "$0")/.."
if ! git diff --quiet HEAD -- index.html css js manifest.webmanifest sw.js icons docs/AGENTS.md; then
  echo "The app files have uncommitted changes; commit them first." >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/.vercel"
cp -R index.html css js manifest.webmanifest sw.js icons "$tmp/"
mkdir "$tmp/docs" && cp docs/AGENTS.md "$tmp/docs/"
cp .vercel/project.json "$tmp/.vercel/"
echo "Deploying $(git rev-parse --short HEAD)…"
vercel deploy --prod --yes --cwd "$tmp"
