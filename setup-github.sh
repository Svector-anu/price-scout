#!/usr/bin/env bash
#
# Price Scout — one-shot GitHub setup.
#
# Run this from inside the price-scout/ folder on your own machine:
#
#   bash setup-github.sh                       # public repo named "price-scout"
#   bash setup-github.sh my-name --private     # custom name, private repo
#
# It will: make sure git is set up, create a first commit if needed, and
# (if the GitHub CLI is installed) create the GitHub repo and push to it.
# If the CLI isn't installed, it prints the exact manual steps instead.

set -euo pipefail

REPO_NAME="${1:-price-scout}"
VISIBILITY="public"
for arg in "$@"; do
  case "$arg" in
    --private) VISIBILITY="private" ;;
    --public)  VISIBILITY="public" ;;
  esac
done

info()  { printf "\033[1;34m›\033[0m %s\n" "$1"; }
ok()    { printf "\033[1;32m✓\033[0m %s\n" "$1"; }
warn()  { printf "\033[1;33m!\033[0m %s\n" "$1"; }

# --- 0. Sanity: are we in the project folder? -------------------------
if [ ! -f "manifest.json" ]; then
  warn "Run this from inside the price-scout/ folder (manifest.json not found here)."
  exit 1
fi

# --- 1. git installed? ------------------------------------------------
if ! command -v git >/dev/null 2>&1; then
  warn "git is not installed. Install it from https://git-scm.com/downloads and re-run."
  exit 1
fi

# --- 2. Identity (only set if missing) --------------------------------
if [ -z "$(git config --global user.email || true)" ]; then
  info "No git identity found. Setting a default — change it later with:"
  info "  git config --global user.name \"Your Name\""
  info "  git config --global user.email \"you@example.com\""
  git config --global user.name "Svector Dev"
  git config --global user.email "svectordev@gmail.com"
fi

# --- 3. Init + commit -------------------------------------------------
if [ ! -d ".git" ]; then
  info "Initializing git repository…"
  git init -q
fi

git add -A
if git diff --cached --quiet 2>/dev/null && git rev-parse HEAD >/dev/null 2>&1; then
  ok "Nothing new to commit."
else
  git commit -q -m "Price Scout: cross-browser price comparison extension" || true
  ok "Created commit."
fi

git branch -M main 2>/dev/null || true

# --- 4. Create the GitHub repo ---------------------------------------
if command -v gh >/dev/null 2>&1; then
  if ! gh auth status >/dev/null 2>&1; then
    info "You're not signed in to GitHub yet. A browser window will open…"
    gh auth login
  fi
  info "Creating GitHub repo '$REPO_NAME' ($VISIBILITY) and pushing…"
  gh repo create "$REPO_NAME" "--$VISIBILITY" --source=. --remote=origin --push
  ok "Done! Your repo:"
  gh repo view --json url -q .url 2>/dev/null || true
else
  warn "GitHub CLI (gh) is not installed — finishing the manual way."
  echo
  echo "  1. Install the CLI (recommended):  https://cli.github.com"
  echo "     ...then re-run this script."
  echo
  echo "  OR do it by hand:"
  echo "  2. Create an EMPTY repo at https://github.com/new named '$REPO_NAME'"
  echo "     (do NOT add a README or license — you already have them)."
  echo "  3. Then run:"
  echo
  echo "       git remote add origin https://github.com/<your-username>/$REPO_NAME.git"
  echo "       git push -u origin main"
  echo
fi
