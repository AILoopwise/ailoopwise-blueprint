# Changelog

Versions are dated: `vYYYY.MM.DD`, the day the release is tagged. Each release on GitHub carries the ZIP and its SHA256 checksum.

## v2026.12.16

- `owasp-check.sh` and `audit-dependencies.sh` now reach Claude. Before, they ended with exit code 0, so their warnings went nowhere. The OWASP check looks only at newly written text; the audit stays silent when it finds nothing.
- New hook `comment-guard.mjs`: keeps dates, ticket IDs and long explanations out of code comments.
- The command guard no longer prints a `/dev/stdin` error line with its messages.
- Agents now say what they did not check, and the implementer shows the output of its checks.
- Project template: "Layout" is replaced by "Not visible in the code", following the current Claude Code guidance to leave out what Claude can read itself. The reviewer agent reports correctness and security problems and skips style.

## v2026.10.24

- `/new-project` now sets up the quality checks for coding projects (Step 8): typecheck, lint, format check, unit tests and one `check` command, each proven to fail on a planted error before it counts. Before, the project template only had empty slots for these commands, and the session-end quality hook had nothing to run.
- pnpm's 7-day delay on new package versions now goes in `pnpm-workspace.yaml` (`minimumReleaseAge: 10080`). pnpm 11 ignores it in `.npmrc` and installed packages only 3 days old.
- Global rules: a new check counts only after it has failed once on a planted error.

## First public release

- Quick start for non-developers: one prompt, three questions, a new project folder with `CLAUDE.md` and three task files.
- Six course pages that go with the video series, with examples (PRD template, continuation prompt, server checklist).
- Command guard rewritten: blocks the commands that lose work (deleting home, `.git`, the current folder; hard resets; force pushes; database and volume resets; reading `.env` files), allows normal work (build folders, `--force-with-lease`, unstaging, `docker compose down`), and blocks when the check itself fails. 716-case test matrix.
- Project checks (lint, typecheck, tests at the end of a session) only run in projects registered on your own machine, never in a downloaded folder.
- Security hooks always run; other global hooks step aside when a project ships its own copy, so nothing runs twice.
- Install and sync merge settings instead of replacing them, keep files you edited (new version saved as `.blueprint-new`), refuse to write through symlinks in projects, and keep dated backups.
- Commands became skills; `/full-auto` and `/semi-auto` start only when you call them.
- Test workflow on Linux, macOS and Windows; releases build a ZIP with the right folder name.
