// Every case runs the hook as Claude Code does: JSON on stdin, exit 2 = blocked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'comment-guard.mjs');
const dir = mkdtempSync(join(tmpdir(), 'cg-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const rc = (tool_input, env = {}, hook_event_name = 'PreToolUse') =>
  spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name, tool_input }), encoding: 'utf8', env: { ...process.env, ...env } }).status;
const edit = (file_path, old_string, new_string) => rc({ file_path, old_string, new_string });
const write = (file_path, content) => rc({ file_path, content }, {}, 'PostToolUse');

test('blocks history and long comments in new code', () => {
  assert.equal(edit('/x/a.sh', 'x=1', 'x=1\n# AB-1041: fixed per Alex\ny=2'), 2, 'ticket ID');
  assert.equal(edit('/x/a.mjs', 'a()', 'a() // changed 2026-12-15'), 2, 'date in trailing comment');
  assert.equal(edit('/x/a.ts', '', '// [DECIDED — Jan, chat] keep it'), 2, 'provenance tag');
  assert.equal(write(join(dir, 'new.mjs'), '// one\n// two\n// three\nexport const a = 1;\n'), 2, '3-line block');
  assert.equal(write(join(dir, 'b.ts'), '/*\n * one\n * two\n * three\n */\nexport {}\n'), 2, '3-line block comment');
  assert.equal(rc({ file_path: '/x/a.py', edits: [{ old_string: 'a', new_string: 'a  # CD-258 was b' }] }), 2, 'MultiEdit');
});

test('lets ordinary work through', () => {
  assert.equal(edit('/x/a.sh', 'x=1', 'x=1   # claude -p would eat the loop\'s stdin'), 0, 'one-line why');
  assert.equal(edit('/x/a.mjs', '', '// why one\n// why two\nconst a = 1;'), 0, 'two lines');
  assert.equal(edit('/x/README.md', '', '2026-12-15 CD-1 decided\n'), 0, 'docs are not code');
  assert.equal(edit('/x/c.json', '', '{"d": "2026-12-15"}'), 0, 'json');
  assert.equal(edit('/x/a.ts', '', 'const d = "2026-12-15"; // ISO-8601, UTF-8, RFC-7231, CVE-2024-1234, PRD US-006/FR-001'), 0, 'standards and string dates');
  assert.equal(edit('/x/a.js', '', '/**\n * Sum two numbers.\n * @param {number} a\n * @param {number} b\n * @returns {number}\n */'), 0, 'JSDoc tags are types, not prose');
  assert.equal(edit('/x/a.ts', '', '// eslint-disable-next-line no-console\n// @ts-expect-error legacy\n// prettier-ignore\nconsole.log(1)'), 0, 'directives');
  assert.equal(write(join(dir, 'lic.ts'), '/*\n * Copyright 2026 X\n * Licensed under MIT\n * see LICENSE\n */\nexport {}\n'), 0, 'license header');
  assert.equal(edit('/x/a.sh', '', '#!/usr/bin/env bash\nset -e'), 0, 'shebang');
  assert.equal(edit('/x/a.mjs', '', '// spec: https://example.org/2026-01-01/x'), 0, 'date inside a URL');
  assert.equal(edit('/x/a.js', '', 'const t = a\n  * b\n  * c\n  * d;'), 0, 'multiplication is not a comment');
  assert.equal(edit('/x/a.py', '', 'x = f()  # type: ignore'), 0, 'python directive');
  assert.equal(edit('/x/a.sh', 'echo "# AB-12 2026-01-01"', 'echo "# AB-12 2026-01-01" >&2'), 0, 'hash inside a string');
});

test('text inside heredocs and multi-line strings is content, not comments', () => {
  const md = '# Plan 2026-12-15\n## AB-1041\n# a\n# b\n# c';
  assert.equal(edit('/x/a.sh', '', `cat > plan.md <<EOF\n${md}\nEOF\necho ok`), 0, 'heredoc');
  assert.equal(edit('/x/a.sh', '', `cat <<-'CRON'\n\t# rebuild 2026-12-15\n\tCRON`), 0, 'quoted, tab-indented heredoc');
  assert.equal(edit('/x/a.sh', '', `${md}\nEOF\necho ok`), 0, 'edit that starts inside a heredoc');
  assert.equal(edit('/x/a.sh', '', `cat <<EOF\nx\nEOF\n# AB-1041 fixed 2026-12-15`), 2, 'a real comment after the heredoc still blocks');
  assert.equal(edit('/x/a.sh', '', `# <<'EOF' expands nothing\nx=1\n# AB-1041 fixed 2026-12-15`), 2, 'a heredoc named inside a comment opens nothing');
  assert.equal(edit('/x/a.py', '', `PROMPT = """\n${md}\n"""\nx = 1`), 0, 'python triple-quoted string');
  assert.equal(edit('/x/a.mjs', '', 'const p = `\n# Plan 2026-12-15\n* one\n* two\n* three\n`;'), 0, 'markdown in a template literal is not a JS comment');
  assert.equal(edit('/x/a.mjs', '', 'const p = `x`;\n// AB-12 2026-12-15'), 2, 'a closed template does not hide a real comment');
});

test('a stray backtick never hides the comments after it (175 real misses in replayed history)', () => {
  assert.equal(edit('/x/a.mjs', '', "const s = t.replace(/[*`_]/g, '');\n// WHY (Jan, 2026-11-18): history"), 2, 'backtick in a regex');
  assert.equal(edit('/x/a.mjs', 'echo OK\n`;', 'echo OK\n`;\n// AB-12 2026-12-15'), 2, 'edit that starts inside a template');
});

test('a TODO points forward, so it may name its ticket and deadline', () => {
  assert.equal(edit('/x/a.ts', '', '// TODO(PROJ-123): drop after the 2027-01-31 migration'), 0, 'TODO with ticket and date');
  assert.equal(edit('/x/a.sh', '', 'x=1  # see dfs/2026-12-09-serp.json'), 2, 'a dated file cited as the reason is still history');
  assert.equal(edit('/x/App.vue', '', '// AB-1041 changed 2026-12-15'), 2, 'vue files are code');
});

test('only NEW lines count: old comments kept or rewritten around do not block', () => {
  const old = '# AB-1 2026-01-01 history\n# line two\n# line three\n# line four\nx=1';
  assert.equal(edit('/x/a.sh', old, old.replace('x=1', 'x=2')), 0, 'edit next to an old long comment');
  const repo = join(dir, 'repo'); spawnSync('git', ['init', '-q', repo]); const f = join(repo, 'old.sh'); writeFileSync(f, old + '\n');
  spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'x', '--allow-empty']);
  spawnSync('git', ['-C', repo, 'add', 'old.sh']); spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x']);
  writeFileSync(f, old + '\ny=2\n');   // the Write has already landed when the hook runs
  assert.equal(write(f, old + '\ny=2\n'), 0, 'Write that keeps the committed lines');
  assert.equal(write(f, old + '\n# AB-9 2026-01-02\n'), 2, 'Write that adds a history comment to a tracked file');
});

test('a Write is never blocked before it lands: it is checked after, so the fix is a small Edit', () => {
  assert.equal(rc({ file_path: join(dir, 'w.mjs'), content: '// AB-1041 2026-12-15\n' }, {}, 'PreToolUse'), 0);
  assert.equal(rc({ file_path: join(dir, 'w.mjs'), content: '// AB-1041 2026-12-15\n' }, {}, 'PostToolUse'), 2);
});

test('the global copy steps aside when the project registers its own, so a slip is reported once', () => {
  const home = join(dir, 'home'), proj = join(dir, 'proj'), gh = join(home, '.claude', 'hooks');
  spawnSync('mkdir', ['-p', gh, join(proj, '.claude', 'hooks')]);
  spawnSync('cp', [HOOK, gh]); spawnSync('cp', [HOOK, join(proj, '.claude', 'hooks')]);
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_input: { file_path: '/x/a.sh', old_string: '', new_string: '# AB-1041' } });
  const run = (file) => spawnSync(process.execPath, [file], { input, encoding: 'utf8', env: { ...process.env, HOME: home, CLAUDE_PROJECT_DIR: proj } }).status;
  assert.equal(run(join(gh, 'comment-guard.mjs')), 2, 'project copy not registered: the global copy runs');
  writeFileSync(join(proj, '.claude', 'settings.json'), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ command: 'node "$CLAUDE_PROJECT_DIR"/.claude/hooks/comment-guard.mjs' }] }] } }));
  assert.equal(run(join(gh, 'comment-guard.mjs')), 0, 'global copy defers');
  assert.equal(run(join(proj, '.claude', 'hooks', 'comment-guard.mjs')), 2, 'project copy runs');
});

test('a hook folder reached through a symlink still checks', () => {
  const link = join(dir, 'linked-hooks');
  symlinkSync(dirname(HOOK), link, 'junction');
  const input = JSON.stringify({ hook_event_name: 'PreToolUse', tool_input: { file_path: '/x/a.sh', old_string: '', new_string: '# AB-1041' } });
  assert.equal(spawnSync(process.execPath, [join(link, 'comment-guard.mjs')], { input, encoding: 'utf8' }).status, 2);
});

test('fails open, and COMMENT_GUARD=off disables it', () => {
  assert.equal(spawnSync(process.execPath, [HOOK], { input: 'not json', encoding: 'utf8' }).status, 0);
  assert.equal(edit('/x/a.sh', '', '# AB-1041'), 2);
  assert.equal(rc({ file_path: '/x/a.sh', old_string: '', new_string: '# AB-1041' }, { COMMENT_GUARD: 'off' }), 0);
});
