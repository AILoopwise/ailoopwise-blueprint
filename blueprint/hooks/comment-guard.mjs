#!/usr/bin/env node
// Flags NEW code comments that carry history or run long: PreToolUse on Edit|MultiEdit blocks, PostToolUse on Write asks for a fix.
// Fails open (exit 0) on anything unexpected: this is a style gate, not a safety gate.
import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, basename, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const HASH = /\.(sh|bash|zsh|py|rb|pl|r)$/i;
const SLASH = /\.(m?[jt]sx?|cjs|cts|mts|vue|svelte|astro|go|rs|java|kt|kts|swift|c|h|cc|cpp|hpp|cs|php|scala|dart)$/i;
const DIRECTIVE = /eslint|prettier-ignore|@ts-|istanbul|c8 ignore|noqa|type:\s*ignore|pylint|shellcheck|biome-ignore|@license|SPDX|#?(end)?region|@jsx|webpackChunkName|<reference|^go:|nolint|fmt:\s*(on|off)|pragma|coding[:=]/i;
const JSDOC_TAG = /^\*?\s*@\w+/;
const DATE = /\b(19|20)\d\d-[01]\d-[0-3]\d\b/;
const TICKET = /\b([A-Z][A-Z0-9]{1,9})-\d{2,}\b/g;
const NOT_TICKETS = new Set(['UTF', 'ISO', 'IEC', 'SHA', 'RFC', 'AES', 'CVE', 'CWE', 'GHSA', 'ES', 'ECMA', 'HTTP', 'PEP', 'IEEE', 'WCAG', 'TLS', 'SSL', 'MD', 'UTC', 'GMT', 'DIN', 'EN', 'NIST', 'RSA', 'HS', 'RS', 'PS', 'CP', 'X', 'BS', 'ANSI', 'POSIX', 'IPV', 'US', 'FR', 'NFR', 'AC', 'REQ', 'UC']);  // spec requirement IDs point at a spec, not at history
const PROVENANCE = /\[(DECIDED|ASSERTED|MEASURED|RULED)\b/;
const FORWARD = /^(TODO|FIXME)\b/;
const MAX_RUN = 2;

function commentOf(line, hash, st) {
  const t = line.trim();
  if (hash) {
    if (t.startsWith('#!')) return null;
    if (t.startsWith('#')) return { text: t.replace(/^#+\s?/, ''), full: true };
  } else {
    if (t.startsWith('//')) return { text: t.replace(/^\/\/+\s?/, ''), full: true };
    if (t.startsWith('/*') || (st.inBlock && t.startsWith('*'))) {
      st.inBlock = !t.includes('*/');
      return { text: t.replace(/^\/?\*+\/?\s?/, '').replace(/\*\/\s*$/, ''), full: true };
    }
    if (st.inBlock) { st.inBlock = !t.includes('*/'); return { text: t.replace(/\*\/\s*$/, ''), full: true }; }
  }
  const m = line.match(hash ? /\s#\s(.*)$/ : /\s\/\/\s(.*)$/);
  if (m && (line.slice(0, m.index).match(/["'`]/g) || []).length % 2 === 0) return { text: m[1], full: false };
  return null;
}

function historyIn(text) {
  if (FORWARD.test(text.trim())) return null;
  const t = text.replace(/https?:\/\/\S+/g, '');
  if (DATE.test(t)) return 'a date';
  if (PROVENANCE.test(t)) return 'a decision/provenance tag';
  for (const [, prefix] of t.matchAll(TICKET)) if (!NOT_TICKETS.has(prefix)) return 'a ticket ID';
  return null;
}

function added(oldText, newText) {
  const pool = new Map();
  for (const l of oldText.split('\n')) pool.set(l, (pool.get(l) || 0) + 1);
  return newText.split('\n').map((l) => {
    const n = pool.get(l) || 0;
    if (n > 0) { pool.set(l, n - 1); return { line: l, isNew: false }; }
    return { line: l, isNew: true };
  });
}

// JS template literals are not tracked: replaying real history, that hid real comments and spared none.
function insideString(line, lang, st) {
  if (lang === 'sh') {
    if (st.heredoc) { if (line.replace(/^\t+/, '').trimEnd() === st.heredoc) st.heredoc = null; return true; }
    const m = line.replace(/(^|\s)#(\s.*)?$/, '').match(/(?<!<)<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (m) st.heredoc = m[2];
    else if (/^[A-Z_][A-Z0-9_]*$/.test(line.trim())) st.orphanEnd = true;
    return false;
  }
  const q = (line.match(/"""|\'\'\'/g) || []).length;
  const was = st.str;
  if (q % 2) st.str = !st.str;
  return was;
}

export function check(filePath, pairs) {
  const hash = HASH.test(filePath);
  if (!hash && !SLASH.test(filePath)) return [];
  const lang = /\.(sh|bash|zsh)$/i.test(filePath) ? 'sh' : /\.py$/i.test(filePath) ? 'py' : hash ? 'other' : 'js';
  const problems = [];
  for (const [oldText, newText] of pairs) {
    let run = [], found = [];
    const st = { inBlock: false, heredoc: null, str: false, orphanEnd: false };
    const flush = () => {
      const body = run.filter((r) => r.text.trim() && !JSDOC_TAG.test(r.text.trim()));
      if (body.length > MAX_RUN && !run.some((r) => /licen[cs]e|copyright/i.test(r.text))) {
        found.push(`line ${run[0].n}: ${body.length}-line comment starting "${body[0].text.trim().slice(0, 60)}" (max ${MAX_RUN} new lines)`);
      }
      run = [];
    };
    let n = 0;
    for (const { line, isNew } of added(oldText, newText)) {
      n++;
      if ((lang === 'sh' || lang === 'py') && insideString(line, lang, st)) { flush(); continue; }
      if (st.orphanEnd) { st.orphanEnd = false; run = []; found = []; continue; }   // the edit began inside a heredoc
      const c = commentOf(line, hash, st);
      if (!c || !isNew) { flush(); continue; }
      if (DIRECTIVE.test(c.text)) { flush(); continue; }
      const h = historyIn(c.text);
      if (h) found.push(`line ${n}: comment with ${h}: "${line.trim().slice(0, 80)}"`);
      if (c.full) run.push({ ...c, n }); else flush();
    }
    flush();
    problems.push(...found);
  }
  return problems;
}

// Run once, not twice: the global copy steps aside when the project registers its own (as the .sh hooks do).
function projectRunsItsOwn() {
  const home = realpathSync(process.env.HOME || ''), proj = process.env.CLAUDE_PROJECT_DIR;
  if (!proj || dirname(realpathSync(fileURLToPath(import.meta.url))) !== join(home, '.claude', 'hooks') || realpathSync(proj) === home) return false;
  return existsSync(join(proj, '.claude', 'hooks', 'comment-guard.mjs'))
    && readFileSync(join(proj, '.claude', 'settings.json'), 'utf8').split('\n').some((l) =>
      l.includes('.claude/hooks/comment-guard.mjs') && !/(\$HOME|~|\/home\/[^/"]+|\/Users\/[^/"]+)\/\.claude\/hooks\//.test(l));
}

function main() {
  if (process.env.COMMENT_GUARD === 'off') return 0;
  try { if (projectRunsItsOwn()) return 0; } catch { /* no project settings or copy: run */ }
  let input;
  try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { return 0; }
  const ti = input.tool_input || {};
  const fp = ti.file_path || '';
  const RULE = 'Rule: comment only a why the code cannot show, in at most one or two lines. No dates, ticket IDs or ' +
    'decision history in code: put those in the commit message.';
  const list = (ps) => `${ps.slice(0, 80).map((p) => `  - ${p}`).join('\n')}${ps.length > 80 ? `\n  … and ${ps.length - 80} more` : ''}\n`;
  if (typeof ti.content === 'string' && typeof ti.new_string !== 'string') {
    // Write is checked AFTER it lands: deleting a comment with a small Edit is cheaper than re-sending the file.
    if (input.hook_event_name === 'PreToolUse') return 0;
    let old = '';
    try {
      old = execFileSync('git', ['-C', dirname(fp), 'show', `HEAD:./${basename(fp)}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { /* new or untracked file: every line is new */ }
    const problems = check(fp, [[old, ti.content]]);
    if (!problems.length) return 0;
    process.stderr.write(`comment-guard: ${fp} was written, but has comments to remove:\n${list(problems)}${RULE} ` +
      'Delete or shorten each listed comment with Edit. Do NOT rewrite the whole file.\n');
    return 2;
  }
  let pairs = [];
  if (Array.isArray(ti.edits)) pairs = ti.edits.map((e) => [e.old_string || '', e.new_string || '']);
  else if (typeof ti.new_string === 'string') pairs = [[ti.old_string || '', ti.new_string]];
  const problems = check(fp, pairs);
  if (!problems.length) return 0;
  process.stderr.write(`BLOCKED by comment-guard (${fp}):\n${list(problems)}${RULE} Fix every listed comment and retry once. ` +
    'Line numbers count from the start of the text you sent.\n');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exit(main());
