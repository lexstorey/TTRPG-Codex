# The Ask box — a local AI assistant for Codex+

Agreed with Alex, 2026-11-27. **Planned, not built.** Nothing here exists in the app yet.

A plain-English Ask box in Codex+ that answers questions about the campaign and can
propose changes, using a model that runs on Alex's desktop. It works only while that PC is
on and the bridge is running.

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
2. **No history.** Each question stands alone. Nothing is stored on the PC, in Supabase
   or in the browser; closing the box clears it. Follow-ups must name the entry again.
3. **The model never writes.** It proposes; the DM approves; the app saves through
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
  a fixed JSON format, returns it, and keeps no logs.
- **The connection**: Tailscale (an HTTPS address only your own devices reach; each phone
  installs it) or a Cloudflare Tunnel (no install on phones; relies on the shared secret).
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

## Releases

1. **Questions only**: the bridge, a setup guide (Ollama, the model, Tailscale or the
   tunnel, the shared secret), the Ask box with chips. Check: a fake bridge (no GPU
   needed); one of every kind of secret seeded, and none of their names or text in what
   the app sends, for the DM and a player; a picked chip sends its exact id; no secret
   entry is ever suggested.
2. **Pending changes**: proposals for simple fields (location, attitude, status, notes),
   the queue and the DM's approval page.
3. **Bigger requests**: relationships, memberships and new entries, through the same
   queue, checked against each field's own picker rules.

## Known limits

- No answers about secret material.
- A local model can still misread a request; answers show the entries they used, and
  every change is approved by a person.
- Broad questions ("what's everyone up to?") are the hardest to gather entries for.
- The first answer after the PC wakes takes 10–20 s while the model loads.
- Tailscale needs installing on each phone; the tunnel instead rests on the shared secret.
