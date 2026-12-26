# Ask box and bridge — build plan

Written 2026-12-26, after Alex approved the Ask box canvas
(https://claude.ai/artifact/J6dvafddXvzb2gQ7RJd3Ci, pages "Ask box in Codex+" and "Bridge on
the PC") and asked for every lesson from LectureWeave+. Where a board and this plan
disagree, the board wins. The ground rules in `AI-ASSISTANT.md` (secrets never reach the
model, no history, the DM approves every change, one question at a time) hold in every
step.

There are two tracks:
- **B** is the bridge, the Windows program on Alex's PC (`bridge/`). Its versions run
  1.x, 2.x and so on.
- **A** is the Ask box inside Codex+ (the app's own versions, v47.x).

They meet at the bridge's two routes: `/health` and `/ask`.

## Track B — the bridge

### B1 · bridge 2.0.0 — the window, the installer, updates (built 26 December; not yet run on the PC)

From the "Bridge on the PC" boards, plus the LectureWeave+ lessons:

| # | What | How | From |
|---|---|---|---|
| 1 | **The window** (boards Ready, Answering, Something is missing, First run) | Tkinter, which comes with Python, so the exe needs nothing new. Click the tray icon to open it; closing it keeps the bridge in the tray. `bridge_window.py` | boards |
| 2 | **Tray menu** (board In the tray) | status line, Open Codex Bridge, Copy the address, Copy the secret, the two switches, Quit; the icon is the sparkle with a status dot | boards |
| 3 | **Who is asking** | `/health` gains `asking` (the asker's first name) while busy; Codex+ uses it in A2 | boards |
| 4 | **Today's counts** | questions, usual answer time, how many waited (409s); in memory only, cleared at midnight, never who asked what | boards |
| 5 | **First run and fixes** | check Ollama (start it), the model (download it with progress, from Ollama's `/api/pull`), Tailscale Funnel (turn it on: `tailscale funnel --bg <port>`; read the address from `tailscale status --json`) | boards |
| 6 | **The secret in Windows Credential Manager** | `bridge_secret.py`: target `CodexBridge/Secret`; a secret found in `config.json` moves there and leaves the file; it falls back to the file if the store refuses or off Windows | LW `credential_store.py` |
| 7 | **Settings in `%LOCALAPPDATA%\CodexBridge`** | moved from beside the exe or `%APPDATA%\CodexBridge` on first run | LW |
| 8 | **Installer** | Inno Setup, for this user only (no admin), `%LOCALAPPDATA%\Programs\CodexBridge`, Start menu entry, starts the bridge when done; `bridge/installer/CodexBridge.iss` | LW `.iss` |
| 9 | **Silent updates** | `bridge_update.py`: every 6 hours (and a minute after start) read the repo's releases, take the newest `bridge-vX.Y.Z` above this one, download `CodexBridge-Setup.exe`, check it against `SHA256SUMS.txt`, and install silently (`/VERYSILENT`, relaunch) once no question has been asked for 2 minutes. The window shows "Update ready · Install now". Portable copies only say a newer one is out. Setting `auto_update` (on) | LW updater |
| 10 | **Versioned releases** | a push to `main` that changes the bridge publishes `bridge-v<VERSION>` if that release doesn't exist yet (no tag to push by hand), with the installer, `CodexBridge-Portable.zip` and `SHA256SUMS.txt`; the rolling `bridge` release keeps `CodexBridge.exe` and gains the installer, so the README link keeps working | LW `release.yml` |
| 11 | **Portable zip** | the exe, the README and the licence notes | LW |
| 12 | **Sounds**, off by default | two short tones, made by `bridge/make_sounds.py` (written here, no outside audio); played with `winsound`, without waiting, when it comes on or goes off. Switch in the window | LW `app_sounds.py` |
| 13 | **A self-test that checks the bundle** | `--self-test` also checks `rules.txt`, both sounds and the tray picture are inside, and that Tkinter loads; the workflow runs it on the built exe **and** on the installed one | LW release workflow |

**Done when:**
- `bridge/test_bridge.py` passes: the old 30 checks, plus checks for `asking`, the counts,
  the secret moving out of `config.json`, the settings folder moving, the update chooser
  and checksum (against a fake GitHub), the Funnel status parser, and the setup checks
  (with a fake Ollama and a fake `tailscale`).
- The window draws every board's state under a virtual screen (Linux, Python 3.12 with
  Tk), and the pictures are compared with the boards by eye.
- On `windows-latest` the workflow builds the exe, runs the self-test on the exe, builds
  the installer, installs it silently, runs the installed self-test, starts it and gets
  `/health`, then publishes.

**Not provable here:** Credential Manager, the installer and a real update on Alex's PC.
The workflow covers the first two on a clean Windows. The update path is proved against a
fake GitHub, and the first real update will be 2.0.1.

### B1.1 · bridge 2.1.0 — backups of the campaign (built 26 December)

Alex: "auto backup the stuff to the bridge in a reasonable system that won't cause too much
load". `bridge_backup.py` reads Supabase with the site's public key, read only. It checks
the save time every 30 minutes, downloads the campaign only when that changed (at most
hourly), and downloads each picture once. It keeps all copies for 2 days, daily for 30,
weekly for 26 weeks. The files are the app's backup format, and Make a restore file
embeds the pictures. Backups never reach the model. A history table inside Supabase was
the alternative. It shares Supabase's failure modes, so it waits unless restores without
the PC are wanted.

### B2 · bridge 2.x — after Alex runs it

- Fix what the first real run shows (Funnel wording, Ollama paths, SmartScreen).
- Sign the exe only if SmartScreen becomes a real nuisance. A certificate costs money
  each year; until then, "More info, then Run anyway" once.

## Track A — the Ask box in Codex+

Each step is one release with its own `tools/v47NN-check.py`. Phases are as in
`AI-ASSISTANT.md`; the boards add the details.

### A1 · v47.1 — the safe view (phase 3; no visible change) — built 26 December

- `133-ask-context.js`: `AskContext.safeView()` and `gather(question, linked)`.
- **Done when:** the check seeds one of every kind of secret and finds none of them in
  `gather` output, for the DM and for a player. This must ship and pass before A2.

### A2 · v47.2 — the Ask box, questions only (phase 4; boards Ready, Your question running, Someone else is asking, An answer, Asleep, Desktop) — built 26 December

- `134-ask-box.js`, `assets/css/76-ask-box.css`:
  - the sparkle button in the campaign bar (110), between Day and sync, and the first row
    of the desktop sidebar (113);
  - brass when open, an amber dot while anyone is being answered, grey when asleep.
- The sheet, under the bar:
  - title "Ask the Codex" and a status line;
  - the question box with "Name an entry" chips (64's mention targets; secrets never
    offered);
  - Ask, and Try asking;
  - the lock note.
- **One question at a time**:
  - a ready bridge that turns busy greys Ask ("Free in a moment") and names the asker from
    `/health`'s `asking`;
  - people can keep typing;
  - while the sheet is open and busy, Codex+ checks every 3 seconds, and Ask lights up when
    the bridge is free;
  - a 409 from `/ask` puts the asker back in that state.
- Your question running: "Reading N entries", the moving bar, Stop waiting. The answer
  waits in memory if you close the sheet, and is gone on reload.
- An answer: the reply, then Read from chips (they open the entries). Answers can be wrong.
  Nothing has been changed.
- Asleep: shown when the bridge is set up but off; Check again.
- **Done when:** with the fake bridge, the check covers every state on the boards at
  360/390/1280; a linked name sends its exact id; nothing survives closing and reopening
  after the answer is read; a secret is never suggested; the spacing and contrast checks
  pass.

### A3 · v47.4 — Pending changes (phase 5; board Pending changes) — built 26 December

- `135-pending-changes.js`: `state.pendingChanges`, the DM's queue (Approve · Edit · Turn
  down), the stale check, counts on Things to watch and the DM Screen.
- **Done when:** as in phase 5.

### A4 · v47.5 — suggested changes (phase 6; board An answer, Suggested change card) — built 26 December

- The card: entry · field, old → new, why, then Send to the DM · Leave it. Only allowed
  fields and valid values are shown.
- The DM's own requests may skip the queue (a setting, off by default).

### A5 · v47.6 and on — phases 7 and 8.

- **v47.6 (phase 7) built 26 December:** relationships, memberships, a god's followers and new
  quests or people, each through Pending changes and each saved by the path a person uses by
  hand. Bridge 2.4.0. Phase 8 (tuning) waits for real use on Alex's PC.

## Order

B1 now. Then A1 → A2, which is the first thing the table sees; it needs B1's `asking` and
Alex's PC set up. Then A3 → A4. B2 whenever Alex reports. Each step: build, run its check
and the related older checks on the new and the old build, update the docs, merge.
