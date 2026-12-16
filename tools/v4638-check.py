#!/usr/bin/env python3
"""
tools/v4638-check.py — v46.38 (Dave, 2026-12-16): Things to watch says how
many days until the next event.

  1  five days away: the row's bold line is "Next event in 5 days" and the date follows
  2  one day away: "Next event tomorrow"; the same day: "Next event today"
  3  a secret event the DM can't name still reads "Secret event"

Synthetic records only. Run:
  python3 -m http.server 8899   (app root)
  python3 tools/v4638-check.py
"""
import os
import sys
import importlib.util

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://localhost:8899/index.html")
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("v4636", os.path.join(HERE, "v4636-check.py"))
v4636 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v4636)
failures = []


def check(name, ok, detail=""):
    print(f"{'  ok  ' if ok else ' FAIL '} {name}{(' — ' + detail) if detail else ''}")
    if not ok:
        failures.append(name)


def row(pg, offset, secret=False):
    pg.evaluate("""([o, secret]) => { Modal.close && Modal.close();
      const d = state.campaign.currentDay;
      state.timeEvents = [{ id: 'ev1', name: 'Harrigan arrives', day: d + o, hour: 23, completed: false, secret }];
      App.openAlerts(); }""", [offset, secret])
    pg.wait_for_timeout(250)
    return pg.evaluate("""() => { const b = [...document.querySelectorAll('#modal b, #modal strong')].find(x => /^Next event/.test(x.textContent.trim()));
      if (!b) return null; const r = b.parentElement.closest('button, li, div') || b.parentElement;
      return { bold: b.textContent.trim(), text: r.textContent.replace(/\\s+/g, ' ').trim() }; }""")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        pg = b.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE, wait_until="load")
        pg.wait_for_function("() => typeof state !== 'undefined' && !!state && typeof App.openAlerts === 'function'", timeout=20000)
        pg.wait_for_timeout(600)
        pg.evaluate(v4636.SETUP)
        r = row(pg, 5)
        check("1 five days away says so", bool(r) and r["bold"] == "Next event in 5 days", str(r))
        check("1 and the date and name follow", bool(r) and "(Day " in r["text"] and "Harrigan arrives" in r["text"], str(r))
        r = row(pg, 1)
        check("2 tomorrow", bool(r) and r["bold"] == "Next event tomorrow", str(r))
        r = row(pg, 0)
        check("2 today", bool(r) and r["bold"] == "Next event today", str(r))
        r = row(pg, 3, True)
        check("3 a secret event keeps its cover", bool(r) and r["bold"] == "Next event in 3 days" and "Secret event" in r["text"], str(r))
        check("no page errors", not errors, "; ".join(errors[:3]))
        b.close()
    print(f"\n{len(failures)} failure(s)" if failures else "\nall passed")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
