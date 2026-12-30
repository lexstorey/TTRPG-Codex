# Codex+ bridge

The program on Alex's PC that lets the Codex+ **Ask box** use a local AI model.
It sits between the website and Ollama:

```
phone / laptop (Codex+ in the browser)
        │  HTTPS, with the shared secret
        ▼
Tailscale Funnel  ── https://<pc-name>.<tailnet>.ts.net
        │  forwards to this PC only
        ▼
CodexBridge.exe   ── 127.0.0.1:8765   (checks the secret and the site, one question at a time)
        │
        ▼
Ollama            ── 127.0.0.1:11434  (qwen2.5:14b on the RTX 4070)
```

The Ask box side never talks to Supabase: the AI sees only the entries a question sends,
and remembers nothing between questions. Separately, the bridge keeps **backups of the campaign** (below), read
from Supabase with a key of its own that can only read. The two never meet. Since 3.0.0 the bridge keeps a **log of questions** (below), on this
PC only. Its settings are `config.json` in `%LOCALAPPDATA%\CodexBridge`. The secret is kept in Windows
Credential Manager (as "CodexBridge/Secret"), not in the file. Since 2.6.0, a request that says
`debug: true` gets the model's raw text and what was dropped back with its answer, for the
app's own log in developer mode.

The plan this belongs to is `design/structure/AI-ASSISTANT.md`.

## Download

**Install it** (recommended): <https://github.com/lexstorey/TTRPG-Codex/releases/download/bridge/CodexBridge-Setup.exe>
It installs for your Windows account only (no admin prompt), adds a Start menu entry,
and can start with Windows. An installed copy **updates itself**: every 6 hours it looks
for a newer `bridge-v…` release, checks the download against the release's
`SHA256SUMS.txt`, and installs it silently once nobody has asked anything for two
minutes. Switch that off in the window if you'd rather not.
The foot of the side says what the last check found, with **Check for updates** to look now
and **Install** once a new version is downloaded. The new version starts by itself: with
its window open if you pressed Install, in the tray if it updated on its own.

Only one copy runs at a time: opening it again shows the window of the copy already running.

Or run it without installing: `CodexBridge.exe` from the same release, or
`CodexBridge-Portable.zip` from a `bridge-v…` release. A portable copy only tells you when
a newer version is out.

It is not signed, so Windows shows "Windows protected your PC" the first time. Choose
**More info**, then **Run anyway**.

## Setup, once (about an hour, most of it downloading)

1. **Ollama.** Install Ollama for Windows from ollama.com. In a terminal:
   ```
   ollama pull qwen2.5:14b
   ollama run qwen2.5:14b "Say hello in five words."
   ```
   The model is about 9 GB and uses about 10 GB of the 4070's 12 GB. Ollama starts with
   Windows on its own.
2. **The bridge.** Run `CodexBridge-Setup.exe`. A brass sparkle appears by the clock,
   with a dot:
   - green: ready;
   - amber: answering a question;
   - grey: not answering.

   Click it to open the window. The first time, it opens on **Set up the Ask box** and
   walks through these steps: it starts Ollama, downloads the model with a progress bar,
   and turns on Tailscale Funnel. Closing the window keeps the bridge running in the
   tray.
3. **The address.** Install Tailscale on the PC (tailscale.com, a free personal
   account) and sign in. Then, in a terminal:
   ```
   tailscale funnel --bg 8765
   ```
   The first time, it gives a link to switch on HTTPS and Funnel for your account.
   Open it, allow both, then run the command again. It prints the address, something like
   `https://alex-pc.tail1234.ts.net`. Funnel stays on after a restart.

   Players install nothing; only the PC runs Tailscale.
4. **Codex+.** On one device: Settings › This device › Ask box. Paste the address and
   the secret: the window has a Copy button for each, and so does the tray menu. The status line should
   read "Ready · qwen2.5:14b". Then **Share with the party**: everyone signed in gets the
   Ask box and nobody else types anything. The campaign keeps it encrypted with the
   party password, never in plain text.

## Backups

The bridge keeps copies of the campaign in `backups\` in the settings folder. It only reads.
- **Its key:** each campaign has a read-only key for this PC. The first phone that is in the
  campaign and has the Ask box brings it, without anybody doing anything. Until then the window
  says "Waiting for a key". The key is in Windows Credential Manager (as
  "CodexBridge/BackupKeys"). A new party password ends it, and the next phone brings another.
- **Load:** every 30 minutes it asks for the time of the last save, which is a few bytes.
  Only when that has changed, and at most once an hour, does it download the campaign
  (under 1 MB). Pictures the campaign uses are downloaded once each.
- **Kept:** every copy from the last 2 days, then one a day for 30 days, then one a week
  for 26 weeks. The newest copy is never deleted. Pictures no kept copy uses are removed.
- **Restore:** each copy is the app's own backup format. In Codex+, Settings › Backups ›
  import it. Its pictures are links to Supabase. If those are gone too, press **Make a
  restore file** in the window: it writes the newest copy with the pictures inside, as the
  app's own export does.
- **Privacy:** the copies hold everything, the DM's secrets included, in plain files on this
  PC. Keep the folder private. Switch backups off in the window if you'd rather not keep them.

## Sleep

Nothing answers while the PC sleeps; the Ask box hides itself until the bridge is
back. Two choices:

- **Keep this PC awake** is on from the start (Alex's choice): the screen still turns
  off, but the PC doesn't sleep while the bridge runs.
- Untick it in the window or the tray menu to let the PC sleep; the Ask box then works only while it's
  awake.

The first answer after the PC wakes takes 10–20 seconds while the model loads.

## The log of questions

Every question is shown in the window as it comes in: who is asking, from which campaign, and
what. Afterwards it stays in the list, by night, with what they saw, which changes were offered
and which were made. Click one to read it, or to copy just that one.

- **Export N new** saves everything not exported yet as one file in Downloads,
  `codex-questions-<date>.md`, to drop into a chat with Claude. The first part is written to be
  read; the "Packed" block at the end holds everything the model was sent and said.
  `python bridge/bridge_log.py <file.md>` unpacks it.
- **Export these** does the same for one night, exported before or not.
- **Clear** (a night), **Clear all** (a campaign, or everything) and **Clear the log** (Settings) ask
  first, and say how many haven't been exported. Files already exported stay.
- It is kept in `questions\` in the settings folder for 90 days, and goes nowhere by itself.
  Switch it off in Settings (`question_log`).
- **What isn't in it:** the bridge's secret; and any secret entry of the Codex. Codex+ takes those
  out before sending, as it does for the model: a secret the asker can see is logged as "someone".
  The Ask box tells people their questions are kept, for as long as they are.

The words come from two places: `POST /ask` (with `said`, `campaign`, `app` and `ref` beside the
question, none of which the model is given), then `POST /note` with the same `ref`, once Codex+
has shown the answer and whenever a change is made. `/health` says `log: true` while it is on.

## Settings (`config.json`)

| Key | Default | Meaning |
|---|---|---|
| `port` | `8765` | Must match the `tailscale funnel` command |
| `model` | `qwen2.5:14b` | Any model `ollama list` shows, e.g. `llama3.1:8b` for speed |
| `allowed_origins` | the Codex+ site | Extra sites allowed to ask; https://codex-plus.pages.dev is always allowed |
| `num_ctx` | `0` | How much the model reads at once, in tokens. 0 lets the bridge choose (2.8.2): 5,120, then 4,096 after two slow answers in a row, and back to 5,120 after 20 quiet minutes (2.8.3). More needs more graphics memory, about 0.19 GB per 1,024; past what the card holds, answers get several times slower |
| `timeout_seconds` | `60` | Longest wait for one answer |
| `keep_awake` | `true` | Stops Windows sleeping while the bridge runs (the screen still turns off) |
| `auto_update` | `true` | Installs new versions by itself, only while nobody is asking |
| `sounds` | `false` | A short tone when it comes on or goes off |
| `setup_done` | `false` | The first-run guide shows until you press Done |
| `question_log` | `true` | Keep the log of questions on this PC, for 90 days |
| `backups` | `true` | Keep copies of the campaign on this PC |
| `backup_folder` | empty | Where to keep them; empty is `backups\` in the settings folder |

The secret is not in this file. To make a new one, delete "CodexBridge/Secret" in Windows
Credential Manager (Windows credentials) and restart the bridge; every device then needs
the new one (share it again from Codex+). A 1.x `config.json` is moved here, and its secret
moved to Credential Manager, the first time 2.0 starts.

`rules.txt` in the settings folder overrides the built-in hidden rules, for trying new
wording.

## For developers

```
python bridge/codex_bridge.py --no-tray     # run without the tray icon or window
python bridge/codex_bridge.py --show-secret
python bridge/codex_bridge.py --self-test   # check every part is there
python bridge/test_bridge.py                # checks against a fake Ollama and a fake GitHub
python bridge/test_window.py [folder]       # draw the window for real, and check it
python bridge/bridge_log.py <file.md>       # unpack an export
python bridge/make_sounds.py                # remake sounds/*.wav
python bridge/make_icon.py                  # remake sparkle.ico
```

| File | What |
|---|---|
| `codex_bridge.py` | the server, the tray, start-up |
| `bridge_window.py` | the window (Tkinter, part of Python) |
| `bridge_log.py` | the log of questions: keeping, clearing, exporting |
| `bridge_setup.py` | Ollama and Tailscale checks and fixes |
| `bridge_update.py` | silent updates |
| `bridge_secret.py` | Windows Credential Manager |
| `bridge_backup.py` | backups of the campaign |
| `installer/CodexBridge.iss` | the Inno Setup installer |
| `make_icon.py` | remakes `sparkle.ico`, the program picture |

The server is the Python standard library only; the tray icon needs `pystray` and
`pillow` (`requirements.txt`). `.github/workflows/bridge-exe.yml` runs the checks, then:
- builds the exe with PyInstaller and runs its self-test;
- builds the installer, installs it silently, and self-tests and starts the installed
  copy;
- makes the portable zip and checksums;
- publishes `bridge-v<VERSION>` (new versions only) and refreshes the `bridge` release.

To release a new version, raise `VERSION` in `codex_bridge.py` and merge.

`bridge/` is left out of the site zip.
