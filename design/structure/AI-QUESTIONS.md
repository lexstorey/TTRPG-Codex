# Questions for the Ask box: your PC and your other AI app

Hand this to the chat that knows your other app. Ask it to answer under each question,
then paste the whole file back into the Codex+ chat. "Don't know" is a fine answer.

What I have so far: Windows 11, RTX 4070 (12 GB), 32 GB RAM. You want players to install
nothing, and you asked whether it can run while the PC sleeps. (It can't: a sleeping PC
answers nothing. The bridge can keep the PC awake instead.)

---

## A · The other app

1. What is it called, and what does it do? One or two sentences.
2. Did you write it, did an AI write it for you, or is it someone else's program? If it is
   on GitHub, which repo?
3. What runs the model? (Ollama, LM Studio, llama.cpp, KoboldCpp, text-generation-webui,
   vLLM, a cloud API, something else.)
4. Which model or models, and what size? (For example "qwen2.5:14b", "llama3.1:8b Q4_K_M".)
   How fast does it answer: seconds for a short reply?
5. What language is it written in? (Python, Node, C#, …) Is it a single .exe, a script you
   run, or a service?
6. How do other devices reach it? On the PC only, over the home Wi-Fi, through Tailscale,
   a Cloudflare Tunnel, ngrok, port forwarding on the router? What address does a phone use
   (the shape only, e.g. `https://something.ts.net`, not the real one)?
7. Does it have a password, key or token to stop strangers using it? How is it sent?
8. Does it start with Windows? Does it have a tray icon?
9. Which port or ports does it listen on? (Ollama's default is 11434. The Codex+ bridge
   wants 8765.)
10. Does it keep history or logs of what was asked? Where?
11. Does it return plain text, or structured data (JSON)? If JSON, does it use the
    model's "JSON mode" or "structured outputs"?
12. Anything that went badly while building it, that I should avoid? (Slow first answers,
    the model ignoring instructions, Windows blocking the exe, antivirus, the GPU running
    out of memory, …)
13. Would you be happy for the Codex+ bridge to share the same Ollama and model with it?
    Will both ever be asked something at the same moment?

## B · The PC

14. Which CPU? (Settings › System › About, "Processor".)
15. How much free space on the drive Ollama would use? (Models are 5–10 GB each.)
16. Is the PC on Ethernet or Wi-Fi?
17. Does it sleep or hibernate on its own? After how long? Would you rather it stayed
    awake while the bridge runs (screen off, PC on), or only answered while you're
    using it?
18. Is it usually on during game sessions? Do you play games or render on it *during*
    sessions? (The model takes about 10 of the 12 GB of graphics memory. A game at the
    same time would fight it for that.)
19. Is Python installed? (`python --version` in a terminal.) Not needed for the .exe;
    useful if something has to be tested.
20. Is Ollama already installed? If so, what does `ollama list` show?
21. Any antivirus besides Windows Defender? Some block unsigned .exe files.

## C · Accounts and connection

22. Do you already have a Tailscale account? (The plan: Tailscale on the PC only, with
    "Funnel" giving it a public HTTPS address. Phones install nothing.)
23. Or a Cloudflare account, and a domain name you own? (The other way to do it. It needs
    a domain for a fixed address.)
24. Is anything already using Tailscale Funnel or a tunnel on this PC?

## D · Using it

25. Who should get the Ask box at first: only you, you and Dave, or everyone at the table?
26. Roughly how many questions a session do you expect? Is waiting 5–15 seconds for an
    answer OK?
27. Three or four real questions you'd ask it, with names changed if you like. (These
    become the first tests.)
28. Should Dave's own change requests skip the approval queue, or wait like everyone
    else's?
