#!/usr/bin/env bash
#
# Set the Ghostty tab title to "<emoji> <cwd-basename>[:<branch>] [— <task>]"
# so Focus Tab can match an agent to its tab. Invoked from Grok hooks.
#
# Usage:
#   tab-status.sh '<emoji>' ['<sound>']
#
# Grok hooks have no controlling tty. We write OSC 2 to the grok process's
# /dev/tty (looked up from ~/.grok/active_sessions.json). We also emit
# {terminalSequence} on stdout in case a future Grok build forwards it.
set -euo pipefail

emoji="${1:-●}"
sound="${2:-}"

input="$(cat)"
cwd="$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null || true)"
cwd="${cwd:-$PWD}"
name="$(basename "$cwd")"

# Grok stdin is camelCase; accept Claude snake_case too.
session="$(printf '%s' "$input" | jq -r '.sessionId // .session_id // "default"' 2>/dev/null || echo default)"
prompt="$(printf '%s' "$input" | jq -r '.prompt // empty' 2>/dev/null || true)"
task_file="${TMPDIR:-/tmp}/grok-task-${session}.txt"
label=""
if [ -n "$prompt" ]; then
  label="$(printf '%s' "$prompt" | tr '\n\r\t' '   ' | tr -d '\000-\037' \
    | sed -E 's/  +/ /g; s/^ //; s/ $//')"
  [ "${#label}" -gt 40 ] && label="${label:0:40}…"
  printf '%s' "$label" > "$task_file" 2>/dev/null || true
elif [ -f "$task_file" ]; then
  label="$(cat "$task_file" 2>/dev/null || true)"
fi

branch="$(git -C "$cwd" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
title="$emoji $name"
[ -n "$branch" ] && [ "$branch" != "HEAD" ] && title="$title:$branch"
[ -n "$label" ] && title="$title — $label"

attention=0
if [ -n "$sound" ]; then
  frontmost="$(osascript -e 'tell application "System Events" to get name of first application process whose frontmost is true' 2>/dev/null || true)"
  case "$(printf '%s' "$frontmost" | tr '[:upper:]' '[:lower:]')" in
    *ghostty*) : ;;
    *)
      sound_file="/System/Library/Sounds/${sound}.aiff"
      [ -f "$sound_file" ] && ( nohup afplay "$sound_file" >/dev/null 2>&1 & )
      attention=1
      ;;
  esac
fi

seq="$(printf '\033]2;%s\007' "$title")"
[ "$attention" -eq 1 ] && seq="${seq}$(printf '\a')"

# Write OSC to the grok process tty when we can find it.
home="${GROK_HOME:-$HOME/.grok}"
pid="$(jq -r --arg sid "$session" '
  if type == "array" then
    [.[] | select((.session_id // .sessionId) == $sid) | .pid] | first // empty
  else empty end
' "$home/active_sessions.json" 2>/dev/null || true)"
if [ -n "${pid:-}" ]; then
  tty="$(ps -p "$pid" -o tty= 2>/dev/null | tr -d ' ' || true)"
  if [ -n "$tty" ] && [ "$tty" != "??" ] && [ -w "/dev/$tty" ]; then
    printf '%s' "$seq" > "/dev/$tty" 2>/dev/null || true
  fi
fi

jq -nc --arg seq "$seq" '{terminalSequence: $seq}'
