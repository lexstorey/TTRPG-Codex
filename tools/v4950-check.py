#!/usr/bin/env python3
"""
tools/v4950-check.py — v49.5 the app behind a login wall (sw.js, index.html's manifest link).

Cloudflare Access puts its own login page in front of a site: with no sign-in, every request is
answered with a redirect to another address. This check stands one up here (the site on localhost,
the login page on 127.0.0.1) and answers as Cloudflare Pages does, with /index.html sent on to /.

  1  a sign-in that has run out shows the login page
  2  the offline copy is still the app: with no signal it opens, before and after signing in again
  3  signing in lands back in the app
  4  a page that isn't the app's (signing out) never becomes the offline copy
  5  an update waits while the sign-in is out, breaks nothing, and arrives after it
  6  the home-screen file (the manifest) is asked for with the sign-in
  7  a device that has only opened the app once opens it with no signal

Run:  python3 tools/v4950-check.py      (it serves the app itself; SITE=<folder> for another copy)
"""
import http.server
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.environ.get("SITE") or os.path.join(os.path.dirname(__file__), ".."))
bad = []


def check(name, ok, detail=""):
    print(f"{'ok   ' if ok else 'FAIL '} {name}" + ("" if ok else f"  {str(detail)[:300]}"), flush=True)
    ok or bad.append(name)


class Wall:
    on, down, build, asked = False, False, "", []


class Site(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def answer(self, code, body=b"", **headers):
        self.send_response(code)
        for k, v in headers.items():
            self.send_header(k.replace("_", "-"), v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if Wall.down:
            self.close_connection = True
            self.connection.close()
            return
        signed = "CF_Authorization=yes" in (self.headers.get("Cookie") or "")
        if path == "/cdn-cgi/access/authorized":
            return self.answer(302, Location="/", Set_Cookie="CF_Authorization=yes; Path=/; HttpOnly")
        if path == "/cdn-cgi/access/logout":
            return self.answer(200, b"<title>out</title><p>You have been signed out.", Content_Type="text/html", Set_Cookie="CF_Authorization=; Path=/; Max-Age=0")
        if path == "/site.webmanifest":
            Wall.asked.append(signed)
        if Wall.on and not signed:
            return self.answer(302, Location=f"http://127.0.0.1:{LOGIN}/login")
        if path == "/index.html":
            return self.answer(308, Location="/")
        if path == "/sw.js" and Wall.build:
            body = open(os.path.join(ROOT, "sw.js"), "rb").read()
            return self.answer(200, re.sub(rb"const VERSION = '[^']+'", b"const VERSION = '" + Wall.build.encode() + b"'", body), Content_Type="text/javascript")
        super().do_GET()

    def end_headers(self):                                # as _headers has it: the page is asked for every time
        if self.path.split("?")[0] in ("/", "/sw.js") and self.command == "GET":
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Login(Site):
    def do_GET(self):
        self.answer(200, f"<title>login</title><a href='http://localhost:{SITE}/cdn-cgi/access/authorized'>in</a>".encode(), Content_Type="text/html")


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

    def handle_error(self, *a):
        pass


site, login = Server(("localhost", 0), Site), Server(("127.0.0.1", 0), Login)
SITE, LOGIN = site.server_address[1], login.server_address[1]
APP = f"http://localhost:{SITE}/"


def main():
    for s in (site, login):
        threading.Thread(target=s.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []

        def device():
            pg = b.new_context(viewport={"width": 390, "height": 844}).new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(APP, wait_until="load")
            pg.wait_for_function("() => navigator.serviceWorker.controller && navigator.serviceWorker.getRegistration().then(r => !!r.active && !r.installing)", timeout=20000)
            return pg

        def is_app(pg):
            return pg.title() == "Codex+" and pg.evaluate("() => typeof App !== 'undefined' && !!document.querySelector('.player-gate.active, .screen.active')")

        def visit(pg, url=APP):
            try:
                pg.goto(url, wait_until="load", timeout=15000)
                pg.wait_for_timeout(400)
            except Exception as e:                                # no page at all
                return str(e).split("\n")[0]
            return pg.title()

        # 7: first, one visit only
        pg = device()
        Wall.down = True
        got = visit(pg)
        check("7 opened once, then no signal: it opens", got == "Codex+" and is_app(pg), got)
        Wall.down = False
        pg.context.close()

        # 1, 2, 3
        pg = device()
        visit(pg)
        Wall.on = True
        got = visit(pg)
        check("1 with no sign-in, the login page shows", got == "login", got)
        Wall.down = True
        got = visit(pg)
        check("2 then no signal: the app still opens", got == "Codex+" and is_app(pg), got)
        Wall.down = False
        visit(pg)
        pg.click("a")
        pg.wait_for_url(APP, timeout=10000)
        pg.wait_for_timeout(500)
        check("3 signing in lands back in the app", is_app(pg), pg.title())
        Wall.down = True
        got = visit(pg)
        check("2 and with no signal after that", got == "Codex+" and is_app(pg), got)
        Wall.down = False

        # 6: a device's first visit after signing in, before the app's own copy of the file answers
        first = b.new_context().new_page()
        first.goto(f"http://localhost:{SITE}/cdn-cgi/access/authorized", wait_until="load")
        Wall.asked.clear()
        m = first.context.new_cdp_session(first).send("Page.getAppManifest")
        check("6 the home-screen file is asked for with the sign-in, and read", "Codex+" in (m.get("data") or "") and all(Wall.asked), [Wall.asked, m.get("errors")])
        first.context.close()

        # 4
        got = visit(pg, APP + "cdn-cgi/access/logout")
        check("4 signing out shows its own page", got == "out", got)
        Wall.down = True
        got = visit(pg)
        check("4 and isn't kept as the app", got == "Codex+" and is_app(pg), got)
        Wall.down = False

        # 5: signed out now. A new version is up; the app open on the offline copy looks for it.
        Wall.build = "web-v99.0"
        r = pg.evaluate("() => navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => 'found', () => 'not yet')")
        check("5 the update can't be had while the sign-in is out", r == "not yet" and is_app(pg), r)
        visit(pg)
        pg.click("a")
        pg.wait_for_url(APP, timeout=10000)
        pg.evaluate("() => navigator.serviceWorker.getRegistration().then(r => r.update())")
        pg.wait_for_function("() => caches.keys().then(k => k.some(x => x.includes('web-v99.0')) && !k.some(x => x.includes('shell') && !x.includes('web-v99.0')))", timeout=30000)
        Wall.down = True
        got = visit(pg)
        check("5 after signing in it arrives, and opens with no signal", got == "Codex+" and is_app(pg), got)
        Wall.down = False
        check("no script errors", not errors, errors[:3])
        b.close()
    print("PASS" if not bad else f"{len(bad)} failed")
    os._exit(1 if bad else 0)


if __name__ == "__main__":
    main()
