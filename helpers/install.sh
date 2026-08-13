#!/usr/bin/env bash
#
# Install the Grok Fleet hooks:
#
#   ~/.grok/hooks/tab-status.sh       status emoji + tab title (Focus Tab)
#   ~/.grok/hooks/fleet-register.sh   finer agent state / task / diff
#   ~/.grok/hooks/grok-fleet.json     hook wiring (Grok loads *.json here)
#
# Idempotent. Grok has built-in worktrees (`grok --worktree`) so there is no
# separate spawn binary. macOS + jq.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
home="${GROK_HOME:-$HOME/.grok}"
hooks="$home/hooks"

command -v jq >/dev/null 2>&1 || {
  echo "✗ jq is required (the hooks and this installer use it). Install: brew install jq" >&2
  exit 1
}

mkdir -p "$hooks"
for h in tab-status.sh fleet-register.sh; do
  cp "$here/hooks/$h" "$hooks/$h"
  chmod +x "$hooks/$h"
  echo "✓ installed $hooks/$h"
done

cp "$here/hooks/grok-fleet.json" "$hooks/grok-fleet.json"
echo "✓ installed $hooks/grok-fleet.json"

echo
echo "→ Restart Grok (or run /hooks and press r) so the new hooks load."
echo "→ First tab-open action will prompt for Accessibility (System Settings →"
echo "   Privacy & Security → Accessibility → enable Ghostty and Raycast)."
