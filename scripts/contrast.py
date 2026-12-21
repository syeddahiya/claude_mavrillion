import json, re, sys
from PIL import Image, ImageFilter
import numpy as np
e = json.load(open(sys.argv[1]))
def lin(c):
    c = c / 255.0
    return np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lum(rgb):
    l = lin(rgb.astype(np.float32))
    return 0.2126 * l[..., 0] + 0.7152 * l[..., 1] + 0.0722 * l[..., 2]
def load(p):
    try: return np.asarray(Image.open(p).convert("RGB"))
    except FileNotFoundError: return None
out = {}
for state, v in e["states"].items():
    c, bg, raw = (load(f"docs/screens/3b/_{k}-{state}.png") for k in ("c", "bg", "raw"))
    if c is None or bg is None: continue
    glyph = (np.abs(c.astype(int) - bg.astype(int)).sum(-1) > 60)
    ring = np.asarray(Image.fromarray((glyph * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    rows = []
    for t in v.get("texts", []):
        m = re.match(r"rgba?\((\d+), (\d+), (\d+)", t["color"])
        if not m: continue
        fg = float(lum(np.array([[list(map(int, m.groups()))]]))[0, 0])
        x0, y0 = int(max(0, t["x"])), int(max(0, t["y"]))
        x1, y1 = int(min(c.shape[1], t["x"] + t["w"])), int(min(c.shape[0], t["y"] + t["h"]))
        if x1 <= x0 or y1 <= y0: continue
        sel = ring[y0:y1, x0:x1]
        if sel.sum() < 10: continue
        def ratio(img, mask):
            l = lum(img[y0:y1, x0:x1])[mask]
            w = float(np.percentile(l, 95)) if fg > 0.4 else float(np.percentile(l, 5))
            return round((max(fg, w) + 0.05) / (min(fg, w) + 0.05), 2)
        large = t["size"] >= 24 or (t["size"] >= 18.66 and t["weight"] >= 700)
        rows.append({"text": t["text"][:48], "px": t["size"], "large": large,
                     "withHalo": ratio(bg, sel), "backdropOnly": ratio(raw, np.ones_like(sel)) if raw is not None else None})
    rows.sort(key=lambda r: r["withHalo"])
    out[state] = rows
    fails = [r for r in rows if r["withHalo"] < (3 if r["large"] else 4.5)]
    print(f"{state}: {len(rows)} labels, min with halo {rows[0]['withHalo'] if rows else '-'}, min backdrop only {min((r['backdropOnly'] or 99) for r in rows) if rows else '-'}, below AA: {len(fails)}")
    for r in fails: print("   ", r)
json.dump(out, open("docs/evidence/3b-contrast.json", "w"), indent=1)
