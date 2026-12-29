# The Ask box — a local AI assistant for Codex+

Agreed with Alex, 2026-11-27. **Phase 1 (the bridge) built 2026-12-26** in `bridge/`;
nothing exists in the app yet.

## Decisions since (2026-12-26)

- **Connection: Tailscale Funnel.** Alex wants players to install nothing. Funnel gives
  the PC a fixed public HTTPS address (`https://<pc>.<tailnet>.ts.net`) with Tailscale on
  the PC only, no domain needed. The shared secret is what keeps strangers out. A
  Cloudflare named tunnel works the same way but needs a domain; a quick tunnel's
  address changes on every restart.
- **Sleep.** A sleeping PC answers nothing. The bridge's tray menu has **Keep this PC
  awake** (Windows `SetThreadExecutionState`; the screen still turns off). Otherwise the
  Ask box simply hides while the PC is asleep.
- **The exe.** `CodexBridge.exe`, built by `.github/workflows/bridge-exe.yml` on Windows
  (checks, PyInstaller, a start-and-`/health` test) and published to the `bridge`
  release. Unsigned: Windows asks once ("More info", "Run anyway").
- **File numbers.** 130 and 131 went to secrets and the DM Screen (v46.33–34), and the
  74/75 stylesheets with them. The Ask box files are now `132-ask-bridge.js`,
  `133-ask-context.js`, `134-ask-box.js`, `135-pending-changes.js` and
  `assets/css/76-ask-box.css`.
- **Answers (2026-12-26)**, from the chat that builds LectureWeave+, Alex's other app:
  the PC is an i7-12700F, 32 GB DDR4-3600, RTX 4070 12 GB (CUDA 12.8 works), a 2 TB NVMe,
  Windows 11 Home, Ethernet and Wi-Fi both available. LectureWeave+ is not an AI chat app and
  not a server (faster-whisper speech-to-text, no ports, no Ollama), so nothing clashes but
  graphics memory while it transcribes. Alex: it runs only now and then, so don't plan
  around it. Its lessons taken: keep slow work off the window's thread (the tray reads a
  cached state), and fail the build when a module isn't bundled (`--self-test`).
- **Alex, later the same day:** keep the PC awake while the bridge runs (bridge 1.2.0
  defaults `keep_awake` on). **Everyone** gets the Ask box; anyone can ask and request
  changes, and every change waits in Pending changes for the DM, as planned. The DM's own
  requests follow the plan too: a setting, off by default.
- **Shared settings (v47.0.1).** One device sets up the bridge and shares it. The campaign
  keeps it encrypted with the party password (`state.campaign.askBridge`), because the
  campaign row is readable with the site's public key.
- **The Ask button** is Lucide's `sparkles` icon (not the emoji): in the campaign bar on a
  phone and the sidebar on a desktop, as phase 4 says. While the bridge is answering
  anyone's question it reads "Answering a question" and nobody else can ask; people can
  still open the box and type.
- Still open: Tailscale account (`AI-QUESTIONS.md` 22); real example questions (27). The
  checks use made-up ones until then.

A plain-English Ask box in Codex+ that answers questions about the campaign and can
propose changes, using a model that runs on Alex's desktop. It works only while that PC is
on and the bridge is running.

**Changed in v48.0 (Alex, 2026-12-28): "Don't need to send to dm. Whole point of this app is that the
players and the DM can edit entries."** Whoever asks taps Make the change and it is made at once, as
theirs, with Undo. Wherever this plan says the DM approves, or Send for approval, read that instead.
The Pending changes page stays only so a request from before can still be decided.

## Ground rules

1. **Secrets never reach the model — for anyone, the DM included.** Excluded before
   anything is sent:
   - entries marked secret (people, quests, places, ships, handouts, organisations, …);
   - DM-only calendar events;
   - secret borders and hidden map markers;
   - plot hooks and DM Screen dossier secrets;
   - DM-only fields inside public entries (DM notes);
   - links to secret entries inside public text, which go as "someone", never the name.
   The filter is the player view with no shared secrets, applied to everyone. The cost:
   no questions about secrets, no proposals for secret entries; those stay manual.
2. **No history for the model.** Each question stands alone. Nothing is stored in Supabase
   or in the browser; closing the box clears it. The PC keeps a log of questions for 90 days
   (Alex, 2026-12-30; bridge 3.0.0), so wrong answers can be put right after a session. It
   holds no secret entry, the Ask box says it is kept, and it can be cleared or switched off. Follow-ups must name the entry again.
3. **The model never writes.** It proposes; the person taps; the app saves through
   `Actions.commit`, so it syncs, appears in What changed, and Undo works. The PC holds
   no Supabase keys and never talks to the database.
4. **One question at a time.** The bridge answers "busy" to a second request.
5. **The Ask box shows only while the bridge answers** a quick health check.

## The pieces

**On the desktop** (Windows 11, RTX 4070 12 GB, 32 GB RAM)
- **Ollama** with **Qwen 2.5 14B** (Llama 3.1 8B if speed matters more), listening on
  localhost only.
- **The bridge**: a small Python program with a tray icon (green while ready). It checks
  a shared secret on every request, adds the hidden rules, asks the model for a reply in
  a fixed JSON format, returns it, and keeps a log of questions on the PC (3.0.0).
- **The connection**: Tailscale Funnel on the PC (a public HTTPS address; nothing on the
  phones; relies on the shared secret). See Decisions.
  A plain `http://` address on the home network won't do: the site is HTTPS and browsers
  block it.

**In Codex+**
- One new script and one stylesheet: the Ask button and sheet, the entry picker, the
  answer view, the proposal cards.
- `state.pendingChanges` (an id array, so the sync merge handles it like any other list)
  and the DM's Pending changes page.

## Exact entries by chip

As someone types, names the Codex knows are suggested (people, characters, places,
quests, ships, organisations, gods, items, handouts), with face or icon and type; aliases
match too ("the Doctor" → Dr Gideon). Tapping one makes it a **chip** carrying the
entry's exact type and id. Secret entries never appear as suggestions.

- Reuses the notes' existing link picker and reference format (`CodexMentions`), not a
  new system.
- Chipped entries are the starting point for what is sent, plus their direct connections.
- A proposal must refer to a chipped entry (or one sent with them); anything else is
  dropped. "Update [Lady Dung]…" can only change Lady Dung.
- Without chips it falls back to the app's search; a proposal that matches more than one
  entry asks the person to pick.

## One question

1. The person types, using chips where they like.
2. Codex+ gathers about 20 entries: the chipped ones and their connections, or the best
   search matches, all after the secret filter, trimmed to the fields that matter.
3. It sends the bridge the question, the asker's name (for tone only) and those entries,
   each with type and id.
4. The bridge adds the hidden rules and asks the model.
5. The reply: `answer` (plain English), `used` (entries relied on, shown as tappable
   links), `proposals` (`{type, id, field, value}` items).

## Hidden rules (sent with every request, never shown)

- Answer only from the entries given; say "I don't know" rather than guess.
- Never claim anything was saved; propose changes only in the fixed format.
- Refer only to entries that were given.
- The app's tone: plain English, short, lower-case sentence style, no exclamation marks.

These keep the model honest. They are not the secrecy lock — the filter is.

## One change

1. A proposal shows as before → after with **Send for approval** · **Cancel**.
2. Codex+ checks it first: the entry exists, it is one that was sent, the field is real
   and editable. Anything else is dropped.
3. Sent proposals wait in **Pending changes** (who asked, when, their words, before →
   after), counted on Things to watch, a dot on Menu, a row on the DM Screen.
4. The DM (or Dev): **Approve** · **Edit then approve** · **Turn down** (optional reason).
   The DM's own requests may skip the queue (a setting).
5. Approval saves through the normal path, logged as "<DM> approved <player>'s change: …".
6. If the entry changed since the request, approval shows the difference and asks again.
7. Pending changes expire after 30 days; approved and turned-down ones clear after a week.
8. The asker sees the outcome in the Ask box.

## Build map

Nine phases. Each app phase is one release with its own `tools/v47NN-check.py`, run
against the previous build like every release. Phases 0–1 happen on Alex's PC and in a new
`bridge/` folder (left out of the deploy zip). Nothing reaches players until phase 4.
"Linked names" are the chips above.

### Phase 0 — the desktop, by hand (Alex, about an hour; no code)

- Install Ollama for Windows; `ollama pull qwen2.5:14b` (about 9 GB).
- Try it in a terminal: answers a question in a few seconds on the 4070.
- Install Tailscale on the PC only; `tailscale funnel --bg 8765`.
- **Done when:** Ollama answers locally, and a phone on mobile data opens the Funnel
  address's `/health` (it answers 403 without the secret, which proves it is reachable).
- Steps: `bridge/README.md`.

### Phase 1 — the bridge (`bridge/`; built 2026-12-26, not in the app)

- `bridge/codex_bridge.py`: an HTTPS endpoint with three routes:
  - `GET /health` → `{ok, model, busy}`;
  - `POST /ask` → the question, the entries and the asker's name in; the model's JSON out;
  - one request at a time (a second gets `busy`), a 60-second limit.
- Checks the shared secret (`Authorization: Bearer …`) on every request; answers only the
  Codex+ site's origin (CORS).
- Holds the hidden rules (`bridge/rules.txt`) and the reply format; asks Ollama with JSON
  output switched on; checks the reply is the agreed shape before returning it.
- No logs of questions or answers; nothing written to disk. (Until 3.0.0: see rule 2.)
- A tray icon: green ready, amber busy, grey stopped; Start with Windows.
- `bridge/README.md`: the setup steps from phase 0 plus running the bridge.
- **Done when:** a test script posts a question with three made-up entries and gets a
  valid answer, a wrong secret is refused, and a second request while busy is turned away.
  **Done:** `bridge/test_bridge.py` (28 checks against a fake Ollama: secret, origin,
  preflight, reply shape, `used`/`proposals` limited to entries sent, size limits, busy,
  the time limit, Ollama stopped, nothing written but `config.json`). Still to do on the
  PC: run it against the real Ollama and model.
- As built: the bridge listens on 127.0.0.1:8765 over plain HTTP; Funnel supplies the
  HTTPS. Origins allowed: the Codex+ site only. Limits: 1,000-character question, 40
  entries, 256 KB body, 10 proposals. Replies use Ollama's structured outputs (a JSON
  schema in `format`), temperature 0.2, `keep_alive` 15 minutes.

### Phase 2 — Codex+ finds the bridge (v47.0; built 2026-12-26)

- Settings › This device › **Ask box**: the bridge address and the shared secret, kept
  on this device only (localStorage, never campaign data, never the cloud).
- `132-ask-bridge.js` (`AskBridge`; as built, also `ask()`, Forget, and `online` re-checks): `health()` with a 3-second limit, re-checked on load,
  on resume and every 5 minutes; `ask(payload)` with the 60-second limit; status `ready ·
  busy · off`.
- A small status line in that settings page: "Ready · qwen2.5:14b" or "Not reachable".
- **Done when:** with a fake bridge in the check, the status follows it (ready, busy, off,
  wrong secret), and nothing is sent anywhere until an address is set.

### Phase 3 — the safe view and the context builder (v47.1; no visible change)

The part that keeps secrets out. Built and proved before any question is asked.

- `AskContext.safeView()`: every Codex entry as a player with no shared secrets sees it,
  for everyone, the DM included:
  - drops entries marked secret, DM-only events, secret borders, hidden map markers,
    plot hooks and dossier secrets;
  - drops DM-only fields inside public entries;
  - turns a link to a secret entry inside public text (`[[codex:type:id]]`, 64's format)
    into "someone".
- `AskContext.gather(question, linked)`: the linked entries and their direct connections
  first; otherwise the app's search on the question; trimmed to about 20 entries and the
  fields that matter (name, type, aliases, role, location, status, attitude, short notes,
  connections by name), each with its type and id.
- **Done when:** the check seeds one of every kind of secret, calls `gather` for a wide
  question as the DM and as a player, and finds none of their names or text anywhere in
  the result; a linked entry is always first; the result stays under the size limit.

### Phase 4 — the Ask box, questions only (v47.2; the first thing people see)

- `134-ask-box.js`, `assets/css/76-ask-box.css`: an Ask button (in the campaign bar on a
  phone, the sidebar on a desktop), shown only while the bridge is ready.
- The sheet: a text box with **linked names** — typing suggests Codex entries from 64's
  `CodexMentions.targets()` (aliases included, secrets never offered); a tap inserts the
  name as a linked chip holding its type and id.
- Ask → "Thinking…" → the answer, with the entries it used as tappable rows (they open
  the record as usual). "I don't know" is shown as such.
- No history: closing the sheet clears it; one question at a time; a busy or stopped
  bridge says so in plain words.
- **Done when:** with the fake bridge, a linked name sends its exact id; the answer and
  its sources draw; nothing is kept after closing; a secret entry is never suggested;
  spacing and contrast checks pass on the sheet at 360/390/1280.

### Phase 5 — Pending changes, the queue (v47.3)

Built and tested on its own before the AI can use it.

- `state.pendingChanges` (an id array): `{id, by, at, request, changes: [{type, id,
  field, before, after}], status, decidedBy, decidedAt, reason}`; `mergeDefaults` guards
  it, the sync merge handles it as a list.
- The DM's **Pending changes** page: oldest first, who asked, their words, before → after;
  **Approve · Edit then approve · Turn down** (optional reason). Approve applies through
  `Actions.commit("<DM> approved <name>'s change: …")`.
- Stale check: if the entry's field no longer matches `before`, approval shows the
  difference and asks again.
- Counts on Things to watch, a dot on Menu, a row on the DM Screen. Expiry: pending after
  30 days, decided ones after a week.
- **Done when:** the check adds a change by hand, approves it (the field changes, What
  changed logs it, Undo restores it), turns one down (nothing changes), and catches a
  stale one.

### Phase 6 — the AI proposes simple changes (v47.4)

- The reply's `proposals` for **location, attitude, status, job/role and notes** become
  cards in the Ask box: before → after, **Send for approval · Cancel**.
- Before a card is shown the app checks: the entry is one that was sent, the field is in
  the allowed list, the value is valid for that field (attitude from the app's list, a
  location matched to a place). Anything else is dropped silently.
- The DM's own requests may skip the queue (a setting, off by default).
- **Done when:** with the fake bridge returning good and bad proposals, only the good ones
  show; Send adds them to Pending changes; a proposal for an entry that wasn't sent, or a
  made-up field, never appears.

### Phase 7 — bigger changes (v47.5)

- **Relationships** (60's romance and family links) and **memberships** (organisations,
  crews, a god's followers), each checked by the same rules their own pickers use.
- **New entries**: "add a quest: …" becomes a pending new entry with its fields; approval
  creates it through the type's own save.
- **Done when:** the check approves a relationship, a membership and a new quest, and
  each matches what doing it by hand produces.

### Phase 8 — tuning (v47.6, after real use)

- Adjust the hidden rules and the entry selection from what the table actually asks.
- Try Llama 3.1 8B against Qwen 2.5 14B for speed versus accuracy.
- A short "what it can't do" note in the sheet (secrets, follow-ups).

### Order and size

| Phase | Where | Rough size |
|---|---|---|
| 0 | Alex's PC | an hour |
| 1 | `bridge/` | one session |
| 2 | app, v47.0 | small |
| 3 | app, v47.1 | medium (most of the safety) |
| 4 | app, v47.2 | medium |
| 5 | app, v47.3 | medium |
| 6 | app, v47.4 | small |
| 7 | app, v47.5 | medium |
| 8 | both | ongoing |

Phases 0–1 and 2–3 can run in parallel; 4 needs 1–3; 6 needs 4 and 5.

## Known limits

- No answers about secret material.
- A local model can still misread a request; answers show the entries they used, and
  every change is approved by a person.
- Broad questions ("what's everyone up to?") are the hardest to gather entries for.
- The first answer after the PC wakes takes 10–20 s while the model loads.
- Funnel's address is public; the shared secret, the origin check and the rate limit on
  wrong secrets are what keep it closed. Anyone with the secret can ask questions (never
  secrets, never writes). Change it by deleting it from `config.json`.
