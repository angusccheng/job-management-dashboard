#!/usr/bin/env bash
# Claude Code UserPromptSubmit hook: appends every prompt you send to docs/prompt-log.md,
# with a timestamp and session id. This is the raw record behind the README's AI write-up.
# It never blocks a prompt and prints nothing (stdout from this hook would be added to context).
# Review the log before committing, in case you pasted anything private.

dir="${CLAUDE_PROJECT_DIR:-$(pwd)}"
log="$dir/docs/prompt-log.md"
input="$(cat)"
mkdir -p "$(dirname "$log")"

if [ ! -f "$log" ]; then
  printf '# Prompt log\n\nRaw prompts sent to Claude Code, appended automatically by `.claude/hooks/log-prompt.sh`.\nThe curated write-up is in `docs/ai-log.md` and the README.\n' > "$log"
fi

if command -v python3 >/dev/null 2>&1; then
  printf '%s' "$input" | TS="$(date '+%Y-%m-%d %H:%M:%S')" python3 -c '
import json, os, sys
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(1)
prompt = data.get("prompt", "")
session = (data.get("session_id") or "unknown")[:8]
ts = os.environ.get("TS", "")
print(f"\n## {ts}  ·  session `{session}`\n")
print("````text")
print(prompt)
print("````")
' >> "$log" 2>/dev/null || printf '\n## %s (raw)\n\n%s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$input" >> "$log"
else
  printf '\n## %s (raw)\n\n%s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$input" >> "$log"
fi

exit 0
