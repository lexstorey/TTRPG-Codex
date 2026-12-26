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

The bridge never talks to Supabase and holds no campaign data. It keeps no logs. The
only file it writes is `config.json` (port, model, secret) beside the exe.

The plan this belongs to is `design/structure/AI-ASSISTANT.md`.

## Download

`CodexBridge.exe` is built by GitHub on every change to this folder:
<https://github.com/lexstorey/TTRPG-Codex/releases/download/bridge/CodexBridge.exe>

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
2. **The bridge.** Put `CodexBridge.exe` in a folder of its own, for example
   `C:\CodexBridge\`, and run it. A round icon appears by the clock:
   - green: ready;
   - amber: thinking;
   - grey: Ollama isn't running or the model isn't downloaded.

   Right-click it and tick **Start with Windows**.
3. **The address.** Install Tailscale on the PC (tailscale.com, a free personal
   account) and sign in. Then, in a terminal:
   ```
   tailscale funnel --bg 8765
   ```
   The first time, it gives a link to switch on HTTPS and Funnel for your account.
   Open it, allow both, then run the command again. It prints the address, something like
   `https://alex-pc.tail1234.ts.net`. Funnel stays on after a restart.

   Players install nothing; only the PC runs Tailscale.
4. **Codex+.** On each device that should have the Ask box: Settings › This device ›
   Ask box. Paste the address, and the secret (right-click the tray icon › **Copy the
   secret**). The status line should read "Ready · qwen2.5:14b".
   (This setting arrives in v47.0.)

## Sleep

Nothing answers while the PC sleeps; the Ask box hides itself until the bridge is
back. Two choices:

- Right-click the icon › **Keep this PC awake**. The screen still turns off, but the PC
  doesn't sleep while the bridge runs.
- Or leave sleep on, and the Ask box works only while the PC is awake.

The first answer after the PC wakes takes 10–20 seconds while the model loads.

## Settings (`config.json`)

| Key | Default | Meaning |
|---|---|---|
| `port` | `8765` | Must match the `tailscale funnel` command |
| `model` | `qwen2.5:14b` | Any model `ollama list` shows, e.g. `llama3.1:8b` for speed |
| `allowed_origins` | the Codex+ site | Sites allowed to ask |
| `timeout_seconds` | `60` | Longest wait for one answer |
| `keep_awake` | `false` | Set from the tray menu |
| `secret` | made on first run | Delete it and restart to make a new one; every device then needs the new one |

`rules.txt` beside the exe overrides the built-in hidden rules, for trying new wording.

## For developers

```
python bridge/codex_bridge.py --no-tray     # run without the tray icon
python bridge/codex_bridge.py --show-secret
python bridge/test_bridge.py                # checks against a fake Ollama
```

The bridge itself is the Python standard library only; the tray icon needs `pystray`
and `pillow` (`requirements.txt`). `.github/workflows/bridge-exe.yml` runs the checks,
builds the exe with PyInstaller, starts it and asks `/health`, then publishes it.

`bridge/` is left out of the site zip.
