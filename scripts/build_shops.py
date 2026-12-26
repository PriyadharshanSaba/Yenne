"""Turn raw open data into the small JSON files the app ships.

usage: build_shops.py RAW_DIR OUT_DIR [OSM.json]

RAW_DIR  output of fetch_overture.py
OSM.json optional Overpass `out center tags` response (see fetch_osm.sh)
"""
import collections, difflib, json, math, os, re, sys
import pyarrow.parquet as pq
import shapely

raw, out = sys.argv[1:3]
osm = sys.argv[3] if len(sys.argv) > 3 else None
STATE = "IN-KA"

# ---- what counts as a take-away liquor shop ------------------------------
SHOP_CATS = {"liquor_store", "beer_wine_spirits_store"}
STRONG = re.compile(r"""\bwine\s*-?(shop|store|mart|centre|center|corner|palace|land|world|gate|house|paradise|park|outlet|point|zone|boutique|gallery|cellar)s?\b
  |\bwines\b|\bliquors?\b|\bliquidz\b|\bbrandy\s+shop|\bbeer\s*(and|&)\s*(brandy|wine)
  |\bmrp\s+(wines?|liquor|out\s?let|shop|bar)|\bmsil\b|\btonique\b|\bmadhuloka\b|\bspirit[sz]?\s+zone|\bdrops\s+total
  |ವೈನ್|ಮದ್ಯದಂಗಡಿ|ಮದ್ಯದ\s""", re.I | re.X)
WEAK = re.compile(r"\bwine\b|\bspirit[sz]?\b|\bbooze\b", re.I)      # trusted only with a retail category
RETAIL = {"shopping", "grocery_store", "food_and_beverage_store", "department_store", "convenience_store"}
NOT = re.compile(r"""chit|tour|travel|addict|rehab|helpline|school|college|temple|church|associat|ಸಂಘ|festival|vineyard|winer(y|ies)
  |distiller|brewer|limited|\bltd|\bpvt|\bcafe|dine|dining|restaurant|resta\b|\brest\b|hotel|resort|lodg|residency|kitchen|lounge|\bpub\b|parlou?r
  |de-wine|marriage|skin|fashion|jewel|software|automation|pet\b|paan|non.?alcohol|no\salcohol|homemade|glass|wine\s*red|saree|textile|house\sof\sspirits?\sfilm
  |united\sspirits|holy\s?spirit|toys|stationer|\bpens?\b|vinchur|sky\s?bar|cocktail|kinvah|beverages|traders|enterprises|marketing|headquarters|head\soffice|msil\s(house|bhavan)|girls""", re.I | re.X)
BAR = re.compile(r"\bbar\b", re.I)
MRP_BAR = re.compile(r"\bmrp\b", re.I)
# Karnataka premium chains whose names carry no keyword but whose category does
def classify(name, cat):
    if NOT.search(name): return False
    if BAR.search(name) and not MRP_BAR.search(name): return False   # bars charge above MRP
    if cat in SHOP_CATS: return True
    if STRONG.search(name): return True
    return bool(WEAK.search(name)) and cat in RETAIL

# ---- load ----------------------------------------------------------------
areas = pq.read_table(f"{raw}/areas.parquet", columns=["geometry", "subtype", "region", "names"]).to_pylist()
areas = [a for a in areas if a["region"] == STATE]
state = shapely.from_wkb(next(a["geometry"] for a in areas if a["subtype"] == "region"))
shapely.prepare(state)
RENAME = {"Mysuru District": "Mysuru", "Shimoga": "Shivamogga"}
def tree(kinds):
    g = [(RENAME.get(a["names"]["primary"], a["names"]["primary"]), shapely.from_wkb(a["geometry"])) for a in areas if a["subtype"] in kinds]
    return [n for n, _ in g], [x for _, x in g], shapely.STRtree([x for _, x in g])
D, L = tree({"county"}), tree({"locality", "macrohood", "neighborhood"})
def inside(t, p):
    hit = t[2].query(p, predicate="within")
    return t[0][min(hit, key=lambda i: t[1][i].area)] if len(hit) else ""

t = pq.read_table(f"{raw}/places.parquet", columns=["id", "names", "bbox", "taxonomy", "confidence", "operating_status", "phones", "addresses", "sources"])
b = t["bbox"].combine_chunks()
xs, ys = (b.field(k).to_pylist() for k in ("xmin", "ymin"))
names = t["names"].combine_chunks().field("primary").to_pylist()
# Many listings sharing one exact coordinate = a town-centre default pin, not a real position
stack = collections.Counter((round(x, 5), round(y, 5)) for x, y in zip(xs, ys))

stats, cand = collections.Counter(), []
cats = t["taxonomy"].combine_chunks().field("primary").to_pylist()
for i, n in enumerate(names):
    if not n or not classify(n, cats[i]): continue
    p = shapely.Point(xs[i], ys[i])
    if not state.contains(p): stats["outside state"] += 1; continue
    r = t.slice(i, 1).to_pylist()[0]
    if r["operating_status"] == "permanently_closed": stats["closed"] += 1; continue
    if stack[(round(xs[i], 5), round(ys[i], 5))] >= 5: stats["default pin"] += 1; continue
    if r["confidence"] < 0.3: stats["low confidence"] += 1; continue
    ad = (r["addresses"] or [{}])[0]
    cand.append(dict(n=n, x=xs[i], y=ys[i], c=r["confidence"], ph=(r["phones"] or [""])[0], a=ad.get("freeform") or "", s="overture"))
stats["overture kept"] = len(cand)

if osm:
    for e in json.load(open(osm))["elements"]:
        g, tg = e.get("center", e), e.get("tags", {})
        n = tg.get("name:en") or tg.get("name") or "Wine shop"
        if tg.get("shop") not in ("alcohol", "wine") or NOT.search(n) or (BAR.search(n) and not MRP_BAR.search(n)): continue
        if any(k.startswith(("disused", "abandoned")) for k in tg) or not state.contains(shapely.Point(g["lon"], g["lat"])): continue
        a = ", ".join(tg[k] for k in ("addr:street", "addr:suburb", "addr:city") if k in tg)
        cand.append(dict(n=n, x=g["lon"], y=g["lat"], c=1.5, ph=tg.get("phone") or tg.get("contact:phone") or "", a=a, s="osm"))
        stats["osm kept"] += 1

# ---- merge duplicates ----------------------------------------------------
def dist(a, b):
    k = math.cos(math.radians(a["y"]))
    return math.hypot((a["x"] - b["x"]) * k, a["y"] - b["y"]) * 111195
def norm(n):
    n = re.sub(r"\b(sri|shri|shree|sree|the|new)\b", "", n.lower())
    n = re.sub(r"\b(wines?|shops?|stores?|liquors?|outlet|mart|centre|center|and|spirits?|bar|mrp)\b", "", n)
    return re.sub(r"[^\w]", "", n)
def same(a, b):
    d = dist(a, b)
    if d < 1000 and a["a"] and (a["n"].lower(), a["a"].lower()) == (b["n"].lower(), b["a"].lower()): return True
    if d > 250: return False
    na, nb = norm(a["n"]), norm(b["n"])
    if not na or not nb: return d < 40
    r = difflib.SequenceMatcher(None, na, nb).ratio()
    return r > .8 or (d < 40 and (r > .6 or na in nb or nb in na)) or d < 3
cand.sort(key=lambda s: -s["c"])      # hand-mapped OSM points win, then highest confidence
keep = []
for s in cand:
    m = next((k for k in keep if abs(k["y"] - s["y"]) < .009 and same(k, s)), None)
    if m:
        m["ph"], m["a"] = m["ph"] or s["ph"], m["a"] or s["a"]
        stats["merged duplicates"] += 1
    else: keep.append(s)

# ---- write ---------------------------------------------------------------
os.makedirs(out, exist_ok=True)
rows = []
for s in sorted(keep, key=lambda s: (s["y"], s["x"])):
    p = shapely.Point(s["x"], s["y"])
    n = re.sub(r"\s+", " ", s["n"]).strip()
    if n.isupper() or n.islower(): n = re.sub(r"\bMsil\b", "MSIL", re.sub(r"\bMrp\b", "MRP", n.title()))
    kind = "msil" if re.search(r"\bmsil\b", n, re.I) else "shop"
    rows.append([n, round(s["y"], 6), round(s["x"], 6), inside(L, p), inside(D, p), re.sub(r"\s+", " ", s["a"]).strip(), s["ph"], kind, s["s"]])
json.dump({"fields": ["name", "lat", "lon", "area", "district", "address", "phone", "kind", "source"], "rows": rows},
          open(f"{out}/shops.json", "w"), ensure_ascii=False, separators=(",", ":"))

seen, places = set(), []
for d in pq.read_table(f"{raw}/divisions.parquet", columns=["names", "subtype", "class", "region", "bbox"]).to_pylist():
    if d["region"] != STATE or d["subtype"] not in ("locality", "macrohood", "neighborhood"): continue
    if d["class"] in ("village", "hamlet"): continue
    n, x, y = d["names"]["primary"], d["bbox"]["xmin"], d["bbox"]["ymin"]
    dn = inside(D, shapely.Point(x, y))
    if not dn or (n, dn) in seen: continue
    seen.add((n, dn)); places.append([n, dn, round(y, 4), round(x, 4), {"city": 0, "town": 1}.get(d["class"], 2)])
places.sort(key=lambda p: (p[4], p[0]))
json.dump(places, open(f"{out}/places.json", "w"), ensure_ascii=False, separators=(",", ":"))

print(dict(stats)); print("shops", len(rows), "search places", len(places))
print(collections.Counter(r[4] for r in rows).most_common())
