#!/usr/bin/env bash

# ── Run once, not twice. If this is the global copy (~/.claude/hooks) and the current project
# registers its own copy of this same hook, stop here: the project copy runs instead.
# Project copies always run. Needs no jq.
bp_self="$(basename "${BASH_SOURCE[0]}")"
case "${BASH_SOURCE[0]}" in
  "$HOME"/.claude/hooks/*)
    if [ -n "${CLAUDE_PROJECT_DIR:-}" ] \
      && [ "$(cd "$CLAUDE_PROJECT_DIR" 2>/dev/null && pwd -P)" != "$(cd "$HOME" 2>/dev/null && pwd -P)" ] \
      && [ -f "$CLAUDE_PROJECT_DIR/.claude/hooks/$bp_self" ] \
      && grep -F ".claude/hooks/$bp_self" "$CLAUDE_PROJECT_DIR/.claude/settings.json" 2>/dev/null | grep -qvE '(\$HOME|~|/home/[^/"]+|/Users/[^/"]+)/\.claude/hooks/'; then
      exit 0
    fi ;;
esac
set -euo pipefail

# Dependency vulnerability audit — PostToolUse on Bash
# Runs the package manager's audit after an install and tells Claude (exit 2: the install already
# happened, Claude sees the stderr) only when it finds vulnerabilities.
# Layer: BLUEPRINT (project-level)

input=$(cat)

command=$(echo "$input" | jq -r '.tool_input.command // empty')

[ -z "$command" ] && exit 0

# Only trigger on package install commands
echo "$command" | grep -qE '(npm (install|i)( |$)|yarn (add|install)( |$)|pnpm (install|add)( |$)|bun (install|add)( |$))' || exit 0

run_audit() { # audit command and its arguments
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne 0 ] && echo "$out" | grep -qiE 'vulnerab|severity'; then
        { echo "=== Dependency security audit: vulnerabilities found ==="; echo "$out" | head -20; } >&2
        exit 2
    fi
}

if echo "$command" | grep -qE '^npm '; then
    command -v npm &>/dev/null && run_audit npm audit --omit=dev
elif echo "$command" | grep -qE '^pnpm '; then
    command -v pnpm &>/dev/null && run_audit pnpm audit --prod
elif echo "$command" | grep -qE '^yarn '; then
    if command -v yarn &>/dev/null; then
        # Detect Yarn version: Berry (2+) uses different audit syntax
        yarn_version=$(yarn --version 2>/dev/null | cut -d. -f1)
        if [ "$yarn_version" -ge 2 ] 2>/dev/null; then
            run_audit yarn npm audit --all
        else
            run_audit yarn audit --groups dependencies
        fi
    fi
elif echo "$command" | grep -qE '^bun '; then
    # bun has no native audit — fall back to npm if available
    command -v npm &>/dev/null && run_audit npm audit --omit=dev
fi

exit 0
