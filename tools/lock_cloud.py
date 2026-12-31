"""tools/lock_cloud.py — a made-up cloud with the party lock on it (v49.0), for the checks.

Answers what the app asks Supabase for: the quiet sign-in, the codex_* functions of
tools/sync/lock.sql, the campaign rows and the picture store. Everything is held in this object;
nothing is sent anywhere. Give Cloud.handle to a browser context's route for Cloud.url.

    cloud = Cloud(); cloud.seed("salt", "Salt Table", "party-word", dm="seat-word", data={...})
    ctx.add_init_script(cloud.script); ctx.route(cloud.url + "/**", cloud.handle)

v50.0: cloud.door = True puts Cloudflare's login in front (tools/sync/door.sql). Then a campaign has a
password only if seed(..., locked=True), a device gets nothing until it has been let in, and
ctx.route("**/door", cloud.knock) is the Pages Function that lets it in; cloud.signed_in = False is
somebody whose sign-in there has run out.
"""
import base64
import datetime
import json
import time
import urllib.parse
import uuid

NOW = lambda: datetime.datetime.now(datetime.timezone.utc).isoformat()
STAMP = lambda s: datetime.datetime.fromisoformat(s.replace("Z", "+00:00").replace(" ", "+"))
B64 = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
KINDS = {"npcs", "ships", "flags", "pcs", "maps", "roster", "locations", "place-gallery", "map-levels", "handouts", "fittings"}
HEAD = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, x-client-info, content-type, prefer, accept, accept-profile, content-profile, x-supabase-api-version, x-upsert, cache-control, x-retry-count",
        "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS", "access-control-expose-headers": "*"}


class Cloud:
    key = "sb_publishable_made_up_test_key"

    def __init__(self, url="https://lock-fixture.invalid"):
        self.url, self.down, self.clashes = url, False, 0
        self.camps, self.rows, self.seats, self.users, self.tries, self.keys, self.files, self.log = {}, {}, {}, {}, {}, {}, {}, []
        self.door, self.signed_in, self.let_in, self.knocks, self.ask_keys = False, True, {}, 0, {}

    @property
    def script(self):
        return f"window.__SHACKLES_TEST_CLOUD__ = {{ url: '{self.url}', key: '{self.key}' }};"

    # --- what a check sets up and looks at -----------------------------------------------------
    def seed(self, slug, name, party, dm="", data=None, locked=False):
        self.camps[slug] = {"locked": locked, "name": name, "party": party, "dm": dm, "made": NOW(), "gone": None, "by": None, "kept": None}
        if data is not None:
            self.rows[slug] = {"id": slug, "data": data, "updated_at": NOW()}

    def row(self, slug):
        return (self.rows.get(slug) or {}).get("data")

    def members(self, slug):
        return sorted(role for (u, c), role in self.seats.items() if c == slug)

    def forget_users(self):
        """The cloud has tidied everybody's sign-in away."""
        self.users, self.seats = {}, {}

    def forget_tries(self):
        self.tries = {}

    # --- the door (tools/sync/door.sql, in short) ------------------------------------------------------
    def through(self, me):
        return bool(me) and self.let_in.get(me, 0) > time.time()

    def role(self, me, slug):
        seat = self.seats.get((me, slug))
        if not self.door:
            return seat
        c = self.camps.get(slug)
        return (seat or (None if not c or c["locked"] else "player")) if self.through(me) else None

    def knock(self, route):
        req = route.request
        if req.method != "POST":
            return route.fulfill(status=302, headers={"location": "/"})
        self.knocks += 1
        if self.down:
            return route.abort("internetdisconnected")
        if not self.signed_in:
            return route.fulfill(status=401, body="")
        me = self.users.get((req.headers.get("authorization") or "").replace("Bearer ", "", 1))
        if me:
            self.let_in[me] = time.time() + 3 * 86400
        body = {"ok": True, "until": self.until(me)} if me else {"ok": False, "why": "session"}
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))

    def until(self, me):
        t = self.let_in.get(me)
        return datetime.datetime.fromtimestamp(t, datetime.timezone.utc).isoformat() if t else None

    # --- the lock (tools/sync/lock.sql, in short) ---------------------------------------------------
    def rpc(self, fn, a, me):
        c, slug = self.camps.get(a.get("p_campaign")), a.get("p_campaign")
        role = self.role(me, slug)
        no = lambda why, **more: {"ok": False, "why": why, **more}
        dm = role == "dm" or (role and c and not c["dm"])
        if fn == "campaigns":
            if self.door and not self.through(me):
                return []
            return [{"slug": s, "name": x["name"], "createdAt": x["made"], "role": self.role(me, s), "locked": x["locked"] or not self.door, "door": self.door, "until": self.until(me),
                     "dmLocked": bool(x["dm"]) if self.role(me, s) else None} for s, x in self.camps.items() if not x["gone"]]
        if self.door and not self.through(me) and fn not in ("leave", "backup_stamp", "backup_copy"):
            return no("door")
        if fn == "join":
            if not c or c["gone"]:
                return no("gone")
            if self.tries.get(slug, 0) >= 10:
                return no("wait", wait=15)
            typed = "dm" if c["dm"] and a["p_password"] == c["dm"] else "player" if a["p_password"] == c["party"] else ""
            if not typed:
                self.tries[slug] = self.tries.get(slug, 0) + 1
                return no("wrong")
            self.seats[(me, slug)] = "dm" if role == "dm" else typed
            return {"ok": True, "as": typed, "role": self.seats[(me, slug)], "dmLocked": bool(c["dm"])}
        if fn == "leave":
            return {"ok": True, "left": int(self.seats.pop((me, slug), None) is not None)}
        if fn == "create":
            if not self.door and not any(u == me for u, _ in self.seats):
                return no("outside")
            if a["p_slug"] in KINDS:
                return no("slug")
            if len(a["p_password"]) < 8 and (a["p_password"] or not self.door):
                return no("short")
            slug, k = a["p_slug"], 2
            while slug in self.camps:
                slug, k = f"{a['p_slug']}-{k}", k + 1
            self.seed(slug, a["p_name"].strip(), a["p_password"], a.get("p_dm_password") or "", locked=bool(a["p_password"]))
            self.seats[(me, slug)] = "dm"
            return {"ok": True, "slug": slug, "name": a["p_name"].strip()}
        if fn == "deleted":
            return [{"slug": s, "name": x["name"], "deletedAt": x["gone"], "deletedBy": x["by"]} for s, x in self.camps.items()
                    if x["gone"] and (self.seats.get((me, s)) == "dm" or ((me, s) in self.seats and not x["dm"]))]
        if fn in ("backup_stamp", "backup_copy"):
            slug = self.keys.get(a.get("p_key"))
            row = self.rows.get(slug) or {}
            if fn == "backup_copy":
                return row or None
            return {"ok": True, "id": slug, "name": self.camps[slug]["name"], "deleted": bool(self.camps[slug]["gone"]), "updated_at": row.get("updated_at")} if slug else {"ok": False}
        if not c or not role:
            return no("outside")
        if fn == "rename":
            c["name"] = a["p_name"].strip()
            return {"ok": True}
        if fn == "ask_key":
            return {"ok": True, "key": self.ask_keys.setdefault(slug, base64.b64encode(uuid.uuid4().bytes * 2).decode())}
        if fn == "backup_key":
            k = uuid.uuid4().hex * 2
            self.keys[k] = slug
            return {"ok": True, "key": k}
        if fn == "party_password":
            was = c["locked"] or not self.door
            if len(a["p_new"]) < 8 and (a["p_new"] or not self.door):
                return no("short")
            if was:
                r = self.rpc("join", {"p_campaign": slug, "p_password": a["p_now"]}, me)
                if not r["ok"]:
                    return r
            elif not dm:
                return no("outside")
            if not a["p_new"]:
                c["locked"] = False
                return {"ok": True, "locked": False}
            self.seats.setdefault((me, slug), role)
            c["locked"] = True
            if a["p_new"] == c["dm"]:
                return no("same")
            c["party"] = a["p_new"]
            self.seats = {k: v for k, v in self.seats.items() if k[1] != slug or k[0] == me}
            self.keys = {k: v for k, v in self.keys.items() if v != slug}
            return {"ok": True}
        if not dm:
            return no("outside")
        if fn == "dm_password":
            if a["p_new"] and len(a["p_new"]) < 4:
                return no("short")
            if a["p_new"] and a["p_new"] == c["party"]:
                return no("same")
            c["dm"] = a["p_new"]
            self.seats = {k: ("dm" if k[0] == me else "player") if k[1] == slug else v for k, v in self.seats.items()}
            return {"ok": True, "dmLocked": bool(a["p_new"])}
        if fn == "delete":
            if slug == "the-eternal":
                return no("first")
            c.update(gone=NOW(), by=a["p_by"], kept=self.row(slug))
            self.rows[slug] = {"id": slug, "data": {"__deleted": True, "deletedAt": c["gone"], "deletedBy": a["p_by"]}, "updated_at": NOW()}
            return {"ok": True}
        if fn == "restore":
            self.rows[slug] = {"id": slug, "data": c["kept"], "updated_at": NOW()}
            c.update(gone=None, by=None, kept=None)
            return {"ok": True, "name": c["name"]}
        if fn == "purge":
            if time.time() - STAMP(c["gone"]).timestamp() < 30 * 86400:
                return no("early")
            self.camps.pop(slug), self.rows.pop(slug, None)
            return {"ok": True}
        return no("unknown")

    # --- the front door -------------------------------------------------------------------------------
    def session(self, uid):
        exp = int(time.time()) + 3600
        token = ".".join([B64({"alg": "HS256", "typ": "JWT"}), B64({"sub": uid, "role": "authenticated", "aud": "authenticated", "is_anonymous": True, "exp": exp}), "made-up"])
        self.users[token] = uid
        return {"access_token": token, "token_type": "bearer", "expires_in": 3600, "expires_at": exp, "refresh_token": "r-" + uid,
                "user": {"id": uid, "aud": "authenticated", "role": "authenticated", "email": "", "phone": "", "is_anonymous": True, "app_metadata": {}, "user_metadata": {}, "identities": [], "created_at": NOW(), "updated_at": NOW()}}

    def handle(self, route):
        if self.down:
            return route.abort("internetdisconnected")
        req = route.request
        send = lambda status, body: route.fulfill(status=status, headers=HEAD, content_type="application/json", body=json.dumps(body))
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=HEAD)
        url = urllib.parse.urlparse(req.url)
        path, q = url.path, {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
        me = self.users.get((req.headers.get("authorization") or "").replace("Bearer ", "", 1))
        self.log.append((req.method, path, bool(me)))
        body = lambda: json.loads(req.post_data or "{}")
        if path == "/auth/v1/signup":
            return send(200, self.session(str(uuid.uuid4())))
        if path == "/auth/v1/token":
            uid = str(body().get("refresh_token", ""))[2:]
            return send(200, self.session(uid)) if uid in self.users.values() else send(400, {"code": "refresh_token_not_found", "message": "Invalid Refresh Token: Refresh Token Not Found"})
        if path.startswith("/auth/v1/logout"):
            return route.fulfill(status=204, headers=HEAD)
        if path.startswith("/rest/v1/rpc/codex_"):
            fn = path.rsplit("codex_", 1)[1]
            if not me and fn not in ("campaigns", "backup_stamp", "backup_copy"):
                return send(401, {"code": "42501", "message": "permission denied for function"})
            return send(200, self.rpc(fn, body(), me))
        if path.startswith("/storage/v1/object"):
            return self.pictures(req, path, me, send, body)
        if path != "/rest/v1/shackles_campaign_state":
            return send(404, {"message": "no such path"})
        if not me:
            return send(403, {"code": "403", "message": "This device needs to sign in again"})
        one = "vnd.pgrst.object" in (req.headers.get("accept") or "")
        want = (q.get("id") or "").replace("eq.", "", 1)
        mine = lambda slug: bool(self.role(me, slug))
        give = lambda row: send(200, row if one else [row]) if row else (send(406, {"code": "PGRST116", "details": "The result contains 0 rows", "hint": None, "message": "Cannot coerce the result to a single JSON object"}) if one else send(200, []))
        if req.method == "GET":
            return give(self.rows.get(want) if mine(want) else None)
        sent = body()
        sent = sent[0] if isinstance(sent, list) else sent
        if req.method == "PATCH":
            row = self.rows.get(want) if mine(want) else None
            if not row or ("updated_at" in q and STAMP(q["updated_at"][3:]) != STAMP(row["updated_at"])):
                self.clashes += 1
                return give(None)
        elif not mine(sent.get("id")):
            return send(403, {"code": "42501", "message": "new row violates row-level security policy for table \"shackles_campaign_state\""})
        row = {"id": sent.get("id") or want, "data": sent["data"], "updated_at": sent["updated_at"]}
        self.rows[row["id"]] = row
        return give(row)

    def pictures(self, req, path, me, send, body):
        owner = lambda name: "the-eternal" if name.split("/")[0] in KINDS else name.split("/")[0]
        ok = lambda name: bool(self.role(me, owner(name)))
        if path.startswith("/storage/v1/object/list/"):
            pre = body().get("prefix", "") + "/"
            return send(200, [{"name": n[len(pre):], "id": n, "metadata": {}} for n in self.files if n.startswith(pre) and ok(n)])
        if req.method == "DELETE":
            gone = [n for n in body().get("prefixes", []) if n in self.files and ok(n)]
            for n in gone:
                self.files.pop(n)
            return send(200, [{"name": n} for n in gone])
        name = urllib.parse.unquote(path.split("/shackles-images/", 1)[-1])
        if not ok(name):
            return send(400, {"statusCode": "403", "error": "Unauthorized", "message": "new row violates row-level security policy"})
        self.files[name] = 1
        return send(200, {"Key": "shackles-images/" + name, "Id": name})
