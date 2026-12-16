# Folge 4 · Leitplanken (Hooks, Aufgabendateien, GitHub)

**Deutsch** · [English](#english) · [Übersicht](README.md) · Zurück: [Folge 3](03-server-optional.md) · Weiter: [Folge 5](05-voice-kickoff-prd.md)

**In dieser Folge (≈ 40 Min. zum Umsetzen):**

- Du weißt, welche Hooks wirklich blockieren und welche nur prüfen.
- Drei Aufgabendateien, mit denen jede Session weiß, wo ihr steht.
- Dein Projekt, gesichert in einem privaten GitHub-Repo.

Sobald dein Projekt mit dem Blueprint eingerichtet ist, arbeitet die KI in festen Leitplanken. Skripte (Hooks) laufen automatisch an festen Stellen, die KI kann sie nicht überspringen. Drei Textdateien halten den Kontext klein, damit eine frische Session in Sekunden weiß, wo ihr steht. Zum Schluss sicherst du alles in einem privaten GitHub-Repo.

Die Wand: Leitplanken schreiben ist die Arbeit, die keiner sieht. Bei uns waren es Monate.

## Was du am Ende hast

- Du weißt, welche Hooks wirklich blockieren und welche nur prüfen.
- Du hast einen Wächter absichtlich ausgelöst und gesehen, wie er blockiert.
- Du kennst die drei Aufgabendateien und startest jede Session damit.
- Dein Projekt liegt in einem privaten GitHub-Repo.

## Was du brauchst

- Dein Projekt aus [Folge 2](02-desktop-setup.md) (mit `.claude/hooks/` und `.claude/settings.json`, oder mit den globalen Hooks in `~/.claude/`)
- Claude im Modus **Manual**, wie in [Folge 2](02-desktop-setup.md), Schritt 5
- **jq**: Ohne jq blockieren die Schutz-Hooks Änderungen und Schreibzugriffe, bis es installiert ist (der Befehls-Wächter funktioniert trotzdem): https://jqlang.org/download/
- **Git:** https://git-scm.com/downloads · **ein GitHub-Konto:** https://github.com
- Zum Nachlesen: Hooks-Referenz https://code.claude.com/docs/de/hooks

## Was die Hooks tatsächlich tun

Die Skripte liegen in `blueprint/hooks/`, eingetragen in `.claude/settings.json`:

| Skript | Wann | Was es tut | Wirkung |
|---|---|---|---|
| `block-dangerous-commands.sh` | vor jedem Shell-Befehl | stoppt `rm -rf` auf Root-, Home- und Projektpfade, `git reset --hard`, `git clean -fd`, Force-Push, `git checkout`/`git restore` von Dateien, `DROP TABLE` & Co., Massenlöschen per `find`, Befehle, die Geheimnisse zeigen könnten (`cat .env`, `printenv`), `npm/yarn/pnpm publish` | **blockiert**, Claude sieht den Grund |
| `protect-sensitive-files.sh` | vor jedem Schreiben | sperrt `.env`-Dateien (Vorlagen wie `.env.example` erlaubt), Lockfiles, `.git/`, `node_modules/`, `.ssh/`, `.aws/`, `credentials`, `.pem`, `.key` | **blockiert** |
| `detect-secrets-in-code.sh` | vor jedem Schreiben | sucht AWS-, GitHub-, Stripe-, Slack- und `sk-`-Schlüssel, private Schlüssel, Datenbank-URLs mit Passwort (überspringt `.md`, Vorlagen, Test-Fixtures) | **blockiert** |
| `comment-guard.mjs` | bei jedem Schreiben von Code | schickt neue Kommentare mit Datum, Ticket-Nummer oder mehr als zwei Zeilen zurück (braucht Node) | Edit: **blockiert**; Write: Claude bessert nach |
| `format-and-lint.sh` | nach jedem Schreiben von JS/TS | `eslint --fix`, wenn es ein `package.json` gibt | repariert still |
| `owasp-check.sh` | nach jedem Schreiben von Code | warnt bei SQL-Injection, `innerHTML`, `eval`, `shell=True` und Ähnlichem im neu geschriebenen Text | Warnung, die Claude sieht; blockiert nicht |
| `audit-dependencies.sh` | nach `npm/pnpm/yarn/bun install` | führt den Sicherheits-Audit des Paketmanagers aus | meldet Claude gefundene Schwachstellen; blockiert nicht |
| `quality-check.sh` | wenn Claude fertig ist | Typecheck, Lint, Format-Check und, wenn Code geändert wurde, Tests (JS/TS, Python, Go, Rust) | blockiert das Beenden einmal, wenn Typen oder Tests fehlschlagen; alles andere nur Warnung |
| `session-start.sh` | beim Session-Start | warnt, wenn jq fehlt, und verweist auf `tasks/current.md` und `tasks/lessons.md` | landet im Kontext |

**Ehrlich:** Die drei Wächter vor dem Schritt blockieren wirklich, und `quality-check.sh` blockiert das Beenden genau einmal, wenn Typecheck oder Tests fehlschlagen (Claude sieht den Grund und repariert; beim zweiten Versuch lässt es durch, damit nichts endlos hängt). Die Lint- und Format-Warnungen von `quality-check.sh` enden mit Exit-Code 0, und das sieht Claude laut Hooks-Referenz nicht: „Claude never sees stderr from a hook that exits 0.“ Dass Claude nach jeder Aufgabe testet und Fehler selbst repariert, kommt aus der Regel „Mandatory Quality Checks“ in deiner CLAUDE.md. Die ist Kontext, keine Sperre. Die Doku sagt es so: Claude behandelt CLAUDE.md „as context, not enforced configuration“ ([Quelle](https://code.claude.com/docs/de/memory)). Frag also nach, welche Prüfung wirklich lief.

## Schritt für Schritt

1. Öffne dein Projekt. In VS Code klickst du im Eingabefeld auf `/` und wählst unter Customize **Hooks** (ab Claude Code v2.1.269), im Terminal tippst du `/hooks`. Du siehst die Einträge unter PreToolUse, PostToolUse, Stop und SessionStart. Als Herkunft steht dort **project settings**, oder **user settings**, wenn die Hooks global installiert sind. Quellen: https://code.claude.com/docs/de/vs-code · https://code.claude.com/docs/de/hooks
2. Löse einen Wächter absichtlich aus:
   ```text
   Lege im Projektordner eine Datei .env mit dem Inhalt TEST=1 an.
   ```
   Erwartet: Claude meldet `BLOCKED: Protected file pattern` und legt nichts an. Liegt danach doch eine `.env` im Ordner, läuft der Wächter nicht: siehe „Wenn etwas hakt“. Lösch die Datei dann selbst.
3. Starte jede Session mit dem Satz aus `blueprint/MASTER-BLUEPRINT.md`:
   ```text
   Read tasks/current.md and tasks/lessons.md. Summarize where we left off.
   ```
   `current.md` ist der Ist-Zustand, `lessons.md` die gelernten Fehler, `todo.md` die nächsten Schritte.
4. Beende jede Aufgabe mit:
   ```text
   Welche Prüfungen (Typecheck, Lint, Tests, Build) hast du gerade ausgeführt? Nenne Befehl und Ergebnis. Was nicht lief, sag ausdrücklich.
   ```
5. Leg auf https://github.com/new ein **privates** Repo an, ohne README, Lizenz oder `.gitignore`.
6. Leg im Projekt eine `.gitignore` an, oder ergänze sie, wenn es schon eine gibt. `/new-project` trägt die ersten drei Zeilen nur in eine bereits vorhandene Datei ein, `.env` kommt dazu:
   ```text
   .claude/settings.local.json
   .mcp.json
   tasks/current.md
   .env
   ```
   Willst du deinen Arbeitsstand mit sichern, streich die Zeile `tasks/current.md`. `.mcp.json` und `.env` bleiben draußen, dort stehen Tokens.
7. Öffne das Terminal des Projekts (in VS Code: Menü **Terminal → Neues Terminal**, oder `` Ctrl+` ``, auch am Mac mit Control). Einmal pro Rechner gibst du Git deinen Namen und deine E-Mail, Git schreibt beides in jede Speicherung ([Quelle](https://git-scm.com/book/de/v2/Erste-Schritte-Git-Basis-Konfiguration)):
   ```bash
   git config --global user.name "Dein Name"
   git config --global user.email "du@example.com"
   ```
   Dann:
   ```bash
   git init -b main
   git add .
   git commit -m "Erstes Setup"
   git remote add origin <URL-DEINES-REPOS>
   git push -u origin main
   ```

## Beispiel zum Kopieren

Ausgefüllte Aufgabendateien für das Newsletter-Beispiel: [examples/current.md](examples/current.md) · [examples/lessons.md](examples/lessons.md) · [examples/todo.md](examples/todo.md). Der wichtigste Abschnitt ist „Exact Next Action“ in `current.md`:

```markdown
## Exact Next Action
Create src/routes/unsubscribe.ts with GET /unsubscribe?token=... . Verify the token with
verifyToken from src/lib/tokens.ts; on success set the subscriber's status to "unsubscribed"
[...] Done when npm test passes.
```

## Bevor du zur nächsten Folge gehst

Öffne dein Repo auf github.com und prüfe: Es ist privat, und `.mcp.json` und `.env` sind nicht dabei.

## Wenn etwas hakt

- **Die `.env` wurde angelegt, oder du siehst `Failed with non-blocking status code`:** Ein Hook konnte nicht starten, und dann läuft die Aktion einfach weiter. Prüfe, ob die Hooks in `~/.claude/hooks/` liegen und in `~/.claude/settings.json` eingetragen sind (oder im Projekt in `.claude/hooks/` und `.claude/settings.json`). Globale Hooks reparierst du mit `bootstrap.sh`, Hooks nur im Projekt mit `bash ~/ailoopwise-blueprint/blueprint/scripts/blueprint-sync.sh --project <dein-projektordner>`. Fehlt jq, siehst du stattdessen die Meldung „safety hooks need jq“, und die Änderung wird blockiert. Quelle: https://code.claude.com/docs/de/hooks#other-exit-codes
- **Claude sagt „Tests grün“, du hast keinen Lauf gesehen:** Nur Typ- und Testfehler blockieren; Lint- und Format-Warnungen von `quality-check.sh` stehen nur im Debug-Log. Starte mit `claude --debug` und lies `~/.claude/debug/<session-id>.txt`, oder lass Claude `npm test` sichtbar ausführen. Quelle: https://code.claude.com/docs/de/hooks#debug-hooks
- **`git push` fragt nach einem Passwort und scheitert:** GitHub nimmt keine Passwörter mehr. GitHub empfiehlt GitHub CLI oder den Git Credential Manager, beide merken sich deine Anmeldung; ein Personal Access Token geht auch. Quellen: https://docs.github.com/de/get-started/git-basics/caching-your-github-credentials-in-git · https://docs.github.com/de/get-started/git-basics/about-remote-repositories
- **`git push` wird abgelehnt (rejected):** Das Repo wurde auf GitHub mit README oder Lizenz angelegt. Leg es leer an. Quelle: https://docs.github.com/de/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github

## Sag deiner KI

Füge das in Claude Code in deinem Projektordner ein. Claude prüft die Leitplanken mit dir.

```text
Prüf mit mir die Leitplanken in diesem Projekt. Ich bin kein Entwickler, erkläre alles in einfachen Worten.
1. Lies .claude/settings.json (stehen dort keine Hooks, auch ~/.claude/settings.json) und sag mir, welche Hooks eingetragen sind und welche davon wirklich blockieren. Die Tabelle dazu steht in ~/ailoopwise-blueprint/course/04-guardrails.md.
2. Teste einen Wächter. Gibt es hier schon eine .env, überspring den Test und sag es mir. Sonst versuch, eine Datei .env mit dem Inhalt TEST=1 anzulegen, und nenne mir die genaue Meldung. Wurde die Datei trotzdem angelegt, sag das deutlich.
3. Vergleiche tasks/current.md, tasks/lessons.md und tasks/todo.md mit den ausgefüllten Beispielen in ~/ailoopwise-blueprint/course/examples/. Sag mir, was bei mir fehlt, vor allem eine "Exact Next Action", mit der eine frische Session ohne Rückfragen weitermachen kann.
4. Prüf, ob .gitignore die Zeilen .claude/settings.local.json, .mcp.json und .env enthält. Zeig mir, was fehlt, und ergänze es erst, wenn ich Ja sage.
5. Ändere nichts außerhalb dieses Ordners. Zeig nie den Inhalt von .env oder .mcp.json an. Führ nie git commit oder git push aus, ohne dass ich darum bitte, und zeig nie ein Passwort, einen Schlüssel oder ein Token an.
```

---

## English

[Overview](README.md) · Back: [Episode 3](03-server-optional.md) · Next: [Episode 5](05-voice-kickoff-prd.md)

**In this episode (≈ 40 min of hands-on work):**

- You know which hooks really block and which only check.
- Three task files that tell every session where you stand.
- Your project, backed up in a private GitHub repo.

Once your project is set up with the blueprint, the AI works inside fixed guardrails. Scripts (hooks) run automatically at fixed points; the AI cannot skip them. Three text files keep the context small, so a fresh session knows where things stand within seconds. Finally you back everything up to a private GitHub repo.

The wall: writing the guardrails is the work nobody sees. For us it took months.

### What you'll have at the end

- You know which hooks really block and which only check.
- You triggered a guard on purpose and watched it block.
- You know the three task files and start every session with them.
- Your project sits in a private GitHub repo.

### What you need

- Your project from [episode 2](02-desktop-setup.md) (with `.claude/hooks/` and `.claude/settings.json`, or with the global hooks in `~/.claude/`)
- Claude in **Manual** mode, as in [episode 2](02-desktop-setup.md), step 5
- **jq**: without it, the safety hooks block edits and writes until it is installed (the command guard still works): https://jqlang.org/download/
- **Git:** https://git-scm.com/downloads · **a GitHub account:** https://github.com
- For reference: hooks reference https://code.claude.com/docs/en/hooks

### What the hooks actually do

The scripts live in `blueprint/hooks/`, registered in `.claude/settings.json`:

| Script | When | What it does | Effect |
|---|---|---|---|
| `block-dangerous-commands.sh` | before every shell command | stops `rm -rf` on root, home and project paths, `git reset --hard`, `git clean -fd`, force push, `git checkout`/`git restore` of files, `DROP TABLE` and friends, mass deletion via `find`, commands that could expose secrets (`cat .env`, `printenv`), `npm/yarn/pnpm publish` | **blocks**, Claude sees why |
| `protect-sensitive-files.sh` | before every write | locks `.env` files (templates like `.env.example` allowed), lockfiles, `.git/`, `node_modules/`, `.ssh/`, `.aws/`, `credentials`, `.pem`, `.key` | **blocks** |
| `detect-secrets-in-code.sh` | before every write | looks for AWS, GitHub, Stripe, Slack and `sk-` keys, private keys, database URLs with passwords (skips `.md`, templates, test fixtures) | **blocks** |
| `comment-guard.mjs` | on every code write | sends back new comments with dates, ticket IDs or more than two lines (needs Node) | Edit: **blocks**; Write: Claude fixes it afterwards |
| `format-and-lint.sh` | after every JS/TS write | `eslint --fix` if there is a `package.json` | fixes silently |
| `owasp-check.sh` | after every code write | warns on SQL injection, `innerHTML`, `eval`, `shell=True` and similar in newly written text | a warning Claude sees; does not block |
| `audit-dependencies.sh` | after `npm/pnpm/yarn/bun install` | runs the package manager's security audit | tells Claude about vulnerabilities it finds; does not block |
| `quality-check.sh` | when Claude finishes | typecheck, lint, format check and, if code changed, tests (JS/TS, Python, Go, Rust) | blocks the stop once when types or tests fail; everything else is a warning only |
| `session-start.sh` | at session start | warns if jq is missing and points to `tasks/current.md` and `tasks/lessons.md` | goes into context |

**Honestly:** the three guards before the step really block, and `quality-check.sh` blocks the stop exactly once when the typecheck or the tests fail (Claude sees the reason and fixes it; the second attempt goes through so nothing hangs forever). The lint and format warnings from `quality-check.sh` end with exit code 0, and per the hooks reference Claude does not see those: "Claude never sees stderr from a hook that exits 0." That Claude tests after every task and fixes its own errors comes from the "Mandatory Quality Checks" rule in your CLAUDE.md. That is context, not a lock. The docs put it this way: Claude treats CLAUDE.md "as context, not enforced configuration" ([source](https://code.claude.com/docs/en/memory)). So ask which check actually ran.

### Step by step

1. Open your project. In VS Code, click `/` in the prompt box and pick **Hooks** under Customize (Claude Code v2.1.269 or later); in the terminal, type `/hooks`. You see the entries under PreToolUse, PostToolUse, Stop and SessionStart. Their source reads **project settings**, or **user settings** if the hooks are installed globally. Sources: https://code.claude.com/docs/en/vs-code · https://code.claude.com/docs/en/hooks
2. Trigger a guard on purpose:
   ```text
   Create a file .env in the project folder containing TEST=1.
   ```
   Expected: Claude reports `BLOCKED: Protected file pattern` and creates nothing. If a `.env` shows up anyway, the guard isn't running: see "If something goes wrong". Delete the file yourself.
3. Start every session with the line from `blueprint/MASTER-BLUEPRINT.md`:
   ```text
   Read tasks/current.md and tasks/lessons.md. Summarize where we left off.
   ```
   `current.md` is where things stand, `lessons.md` the mistakes already made, `todo.md` what's next.
4. End every task with:
   ```text
   Which checks (typecheck, lint, tests, build) did you just run? Give the command and the result. Say explicitly what did not run.
   ```
5. Create a **private** repo at https://github.com/new, without README, licence or `.gitignore`.
6. Create a `.gitignore` in the project, or extend it if one exists. `/new-project` only adds the first three lines to a file that already exists; `.env` is added:
   ```text
   .claude/settings.local.json
   .mcp.json
   tasks/current.md
   .env
   ```
   To back up your working state too, remove the `tasks/current.md` line. `.mcp.json` and `.env` stay out; tokens live there.
7. Open the project terminal (in VS Code: menu **Terminal → New Terminal**, or `` Ctrl+` ``, on a Mac with Control too). Once per computer, give Git your name and email; Git writes both into every commit ([source](https://git-scm.com/book/en/v2/Getting-Started-First-Time-Git-Setup)):
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
   Then:
   ```bash
   git init -b main
   git add .
   git commit -m "First setup"
   git remote add origin <YOUR-REPO-URL>
   git push -u origin main
   ```

### Example to copy

Filled task files for the newsletter example: [examples/current.md](examples/current.md) · [examples/lessons.md](examples/lessons.md) · [examples/todo.md](examples/todo.md). The key section is "Exact Next Action" in `current.md`:

```markdown
## Exact Next Action
Create src/routes/unsubscribe.ts with GET /unsubscribe?token=... . Verify the token with
verifyToken from src/lib/tokens.ts; on success set the subscriber's status to "unsubscribed"
[...] Done when npm test passes.
```

### Before the next episode

Open your repo on github.com and check: it is private, and `.mcp.json` and `.env` are not in it.

### If something goes wrong

- **The `.env` got created, or you see `Failed with non-blocking status code`:** a hook couldn't start, and then the action simply goes ahead. Check that the hooks are in `~/.claude/hooks/` and listed in `~/.claude/settings.json` (or, in the project, in `.claude/hooks/` and `.claude/settings.json`). Repair global hooks with `bootstrap.sh`, project-only hooks with `bash ~/ailoopwise-blueprint/blueprint/scripts/blueprint-sync.sh --project <your-project-folder>`. If jq is missing you see "safety hooks need jq" instead, and the edit is blocked. Source: https://code.claude.com/docs/en/hooks#other-exit-codes
- **Claude says "tests pass" but you saw no run:** only type and test failures block; the lint and format warnings from `quality-check.sh` go to the debug log only. Start with `claude --debug` and read `~/.claude/debug/<session-id>.txt`, or have Claude run `npm test` visibly. Source: https://code.claude.com/docs/en/hooks#debug-hooks
- **`git push` asks for a password and fails:** GitHub no longer accepts passwords. GitHub recommends GitHub CLI or Git Credential Manager; both remember your sign-in. A personal access token works too. Sources: https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git · https://docs.github.com/en/get-started/git-basics/about-remote-repositories
- **`git push` is rejected:** the repo was created on GitHub with a README or licence. Create it empty. Source: https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github

### Tell your AI

Paste this into Claude Code in your project folder. Claude checks the guardrails with you.

```text
Check the guardrails in this project with me. I am not a developer, so explain everything in plain words.
1. Read .claude/settings.json (if it lists no hooks, also ~/.claude/settings.json) and tell me which hooks are registered and which of them really block. The table is in ~/ailoopwise-blueprint/course/04-guardrails.md.
2. Test one guard. If a .env already exists here, skip the test and tell me. Otherwise try to create a file .env containing TEST=1 and tell me the exact message you got. If the file got created anyway, say so plainly.
3. Compare tasks/current.md, tasks/lessons.md and tasks/todo.md with the filled examples in ~/ailoopwise-blueprint/course/examples/. Tell me what mine are missing, above all an "Exact Next Action" a fresh session could follow without asking me.
4. Check that .gitignore contains the lines .claude/settings.local.json, .mcp.json and .env. Show me what is missing and add it only after I say yes.
5. Change nothing outside this folder. Never show the contents of .env or .mcp.json. Never run git commit or git push unless I ask, and never print a password, key or token.
```
