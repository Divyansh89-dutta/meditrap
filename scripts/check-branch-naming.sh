#!/usr/bin/env bash
# Usage: scripts/check-branch-naming.sh [branch]   (defaults to the current branch)
# Allowed: feat|fix|docs|refactor|test|chore|release/<lowercase-words-with-dashes>, e.g. feat/websocket-chat
branch="${1:-$(git rev-parse --abbrev-ref HEAD)}"
case "$branch" in main|develop|dependabot/*) exit 0 ;; esac # long-lived branches and bot PRs
if ! printf '%s\n' "$branch" | grep -Eq '^(feat|fix|docs|refactor|test|chore|release)/[a-z0-9][a-z0-9.-]*$'; then
  echo "Invalid branch name: $branch" >&2
  echo "Expected: <feat|fix|docs|refactor|test|chore|release>/<short-description>   e.g. feat/websocket-chat, fix/rate-limiter-bypass" >&2
  exit 1
fi
