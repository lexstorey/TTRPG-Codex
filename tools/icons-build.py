#!/usr/bin/env python3
"""
tools/icons-build.py: regenerate assets/vendor/icons/

Codex+ draws its interface icons from Lucide (lucide-static, ISC) and, for
the three Lucide lacks, Tabler (@tabler/icons, MIT): the set Alex approved
on the pass I canvas (design/icons/). Both are 24px line icons, stroke 2,
round caps and joins. This script takes only the icons in ICONS from each
pinned npm tarball, checks every tarball and SVG against the sha256 in
PROVENANCE.json, turns each SVG into one path `d` string (circles, rects,
lines and polylines become path commands) and writes icons.js. Every icon
was checked pixel for pixel against its original when the set was chosen.

  python3 tools/icons-build.py            # verify and rebuild
  python3 tools/icons-build.py --pin      # after a version change: record sha256s
"""
import hashlib
import io
import json
import os
import re
import sys
import tarfile
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "vendor", "icons")
SETS = {
    "lucide": {"package": "lucide-static", "version": "1.61.0", "license": "ISC",
               "repository": "https://github.com/lucide-icons/lucide",
               "tarball": "https://registry.npmjs.org/lucide-static/-/lucide-static-1.61.0.tgz",
               "path": "package/icons/{}.svg"},
    "tabler": {"package": "@tabler/icons", "version": "3.49.0", "license": "MIT",
               "repository": "https://github.com/tabler/tabler-icons",
               "tarball": "https://registry.npmjs.org/@tabler/icons/-/icons-3.49.0.tgz",
               "path": "package/icons/outline/{}.svg"},
}
# Grouped as on the pass I boards. "tabler:" marks the three from Tabler.
ICONS = [
    # groups and the bottom bar
    "book-open", "map", "ship-wheel", "castle", "calendar-days", "users", "drama", "settings", "menu",
    # channels
    "package", "swords", "flag", "sailboat", "crown", "calendar-clock", "anvil", "party-popper",
    "hourglass", "scroll-text", "clock", "dices", "coins", "file-text", "eye-off", "fishing-hook",
    # bastion rooms
    "bed", "utensils", "sofa", "trees", "chef-hat", "wand-sparkles", "shield", "tent", "sprout",
    "library", "bird", "church", "ghost", "warehouse", "hammer", "flame", "gem", "flower-2",
    "heart-pulse", "flask-conical", "cross", "feather", "tabler:horse", "orbit", "trophy", "archive",
    "zap", "leaf", "paw-print", "telescope", "beer", "lock", "vault", "door-open", "landmark", "blend",
    "sparkles",
    # Captain's Favour berths
    "skull", "tabler:bucket", "scale", "anchor", "heart",
    # alerts, sync, time
    "triangle-alert", "circle-alert", "info", "check", "cloud", "cloud-off", "sun", "moon",
    # buttons
    "undo-2", "plus", "search", "funnel", "pencil", "share-2", "chevron-right", "x", "trash-2", "ellipsis",
    # Codex types
    "scroll", "user-round", "map-pin", "tabler:treasure-chest",
    # v46.0: Settings rows (design/settings/Settings)
    "arrow-left-right", "sliders-horizontal", "smartphone", "message-square", "image", "download", "upload", "eye", "plus-circle",
    # v46.5: the update notice (design/shared/Deleted)
    "refresh-cw",
]
NUM = r"-?(?:\d+\.?\d*|\.\d+)"


def f(v):
    return float(v or 0)


def n(x):
    s = ("%.2f" % x).rstrip("0").rstrip(".")
    return s if s != "-0" else "0"


def to_path(svg):
    """One SVG file's drawn shapes as a single path `d` (fill none, stroke)."""
    out = []
    for el in ET.fromstring(svg).iter():
        t, a = el.tag.split("}")[-1], el.attrib
        if a.get("stroke") == "none":  # Tabler's transparent 24px frame
            continue
        if t == "path":
            d = a["d"].strip()
            # A leading relative move is absolute in its own path but not once
            # paths are joined, so make it absolute.
            m = re.match(rf"m\s*({NUM})[\s,]*({NUM})\s*(.*)$", d, re.S)
            if m:
                rest = m.group(3)
                d = f"M{m.group(1)} {m.group(2)}" + ((" l" + rest) if rest and re.match(r"[-\d.]", rest) else (" " + rest if rest else ""))
            out.append(d)
        elif t == "circle":
            cx, cy, r = f(a["cx"]), f(a["cy"]), f(a["r"])
            out.append(f"M{n(cx - r)} {n(cy)}a{n(r)} {n(r)} 0 1 0 {n(2 * r)} 0a{n(r)} {n(r)} 0 1 0 {n(-2 * r)} 0")
        elif t == "ellipse":
            cx, cy, rx, ry = f(a["cx"]), f(a["cy"]), f(a["rx"]), f(a["ry"])
            out.append(f"M{n(cx - rx)} {n(cy)}a{n(rx)} {n(ry)} 0 1 0 {n(2 * rx)} 0a{n(rx)} {n(ry)} 0 1 0 {n(-2 * rx)} 0")
        elif t == "line":
            out.append(f"M{n(f(a['x1']))} {n(f(a['y1']))}L{n(f(a['x2']))} {n(f(a['y2']))}")
        elif t in ("polyline", "polygon"):
            pts = re.findall(NUM, a["points"])
            pp = [(pts[i], pts[i + 1]) for i in range(0, len(pts), 2)]
            out.append("M" + " L".join(f"{x} {y}" for x, y in pp) + ("Z" if t == "polygon" else ""))
        elif t == "rect":
            x, y, w, h = f(a.get("x")), f(a.get("y")), f(a["width"]), f(a["height"])
            rx = f(a.get("rx") or a.get("ry"))
            if rx:
                out.append(f"M{n(x + rx)} {n(y)}h{n(w - 2 * rx)}a{n(rx)} {n(rx)} 0 0 1 {n(rx)} {n(rx)}v{n(h - 2 * rx)}"
                           f"a{n(rx)} {n(rx)} 0 0 1 {n(-rx)} {n(rx)}h{n(-(w - 2 * rx))}a{n(rx)} {n(rx)} 0 0 1 {n(-rx)} {n(-rx)}"
                           f"v{n(-(h - 2 * rx))}a{n(rx)} {n(rx)} 0 0 1 {n(rx)} {n(-rx)}z")
            else:
                out.append(f"M{n(x)} {n(y)}h{n(w)}v{n(h)}h{n(-w)}z")
    return " ".join(re.sub(r"\s+", " ", d.strip()) for d in out)


def main():
    pin = "--pin" in sys.argv
    prov_path = os.path.join(OUT, "PROVENANCE.json")
    prov = json.load(open(prov_path)) if os.path.exists(prov_path) else {}
    tars, lic, tar_sha = {}, {}, {}
    for key, s in SETS.items():
        raw = urllib.request.urlopen(s["tarball"]).read()
        tar_sha[key] = hashlib.sha256(raw).hexdigest()
        tars[key] = tarfile.open(fileobj=io.BytesIO(raw))
        lic[key] = tars[key].extractfile("package/LICENSE").read().decode()
    paths, shas, bad = {}, {}, []
    for entry in ICONS:
        key, name = entry.split(":") if ":" in entry else ("lucide", entry)
        svg = tars[key].extractfile(SETS[key]["path"].format(name)).read()
        shas[name] = {"set": key, "sha256": hashlib.sha256(svg).hexdigest()}
        if not pin and prov.get("icons", {}).get(name) != shas[name]:
            bad.append(name)
        paths[name] = to_path(svg)
    for key in SETS:
        if not pin and prov.get("sets", {}).get(key, {}).get("tarball_sha256") != tar_sha[key]:
            bad.append(key + " tarball")
    if bad:
        sys.exit(f"sha256 mismatch for {bad}: the package changed. Re-check it, then run with --pin.")
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, "icons.js"), "w") as fh:
        fh.write("/* Generated by tools/icons-build.py from lucide-static " + SETS["lucide"]["version"]
                 + " (ISC) and @tabler/icons " + SETS["tabler"]["version"]
                 + " (MIT); see LICENSE-lucide, LICENSE-tabler and PROVENANCE.json here.\n"
                 "   24px viewBox, drawn with fill none, stroke 2, round caps and joins. Do not edit by hand. */\n")
        fh.write("window.CodexIconPaths = " + json.dumps(paths, ensure_ascii=False, indent=0, separators=(",", ":")) + ";\n")
    for key in SETS:
        open(os.path.join(OUT, f"LICENSE-{key}"), "w").write(lic[key])
    json.dump({"sets": {k: {**{x: s[x] for x in ("package", "version", "license", "repository", "tarball")},
                            "tarball_sha256": tar_sha[k]} for k, s in SETS.items()},
               "icons": shas, "generated": "icons.js (only the icons listed in tools/icons-build.py)"},
              open(prov_path, "w"), indent=2)
    print(f"wrote {len(paths)} icons, {os.path.getsize(os.path.join(OUT, 'icons.js'))} bytes")


if __name__ == "__main__":
    main()
