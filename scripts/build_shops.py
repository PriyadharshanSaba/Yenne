"""Turn raw open data into the small JSON files the app ships.

usage: build_shops.py RAW_DIR OUT_DIR [OSM.json ...]

RAW_DIR  output of fetch_overture.py
OSM.json optional Overpass `out center tags` responses (see fetch_osm.sh)
What counts as a shop is decided in rules.py.
"""
import collections, difflib, json, math, os, re, sys
import duckdb, pyarrow.parquet as pq, shapely
from rules import BAR, BAR_OK, DRY, STRONG, classify, named

raw, out, osm = sys.argv[1], sys.argv[2], sys.argv[3:]
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
data = lambda f: json.load(open(os.path.join(DATA, f)))
OFFICIAL = {"IN-TN"}        # the government's own list is complete here, so other sources are left out

# ---- boundaries ----------------------------------------------------------
areas = [a for a in pq.read_table(f"{raw}/areas.parquet", columns=["geometry", "subtype", "class", "region", "country", "names"]).to_pylist() if a["country"] == "IN" and a["region"]]
STATES = {a["region"]: a["names"]["primary"] for a in areas if a["subtype"] == "region"}
RENAME = {"Shimoga": "Shivamogga", "Surat (Gujarat)": "Surat"}
def tidy(n): return RENAME.get(n, re.sub(r"\s+district$", "", n, flags=re.I))
def tree(kinds, label):
    g = [(label(a), shapely.from_wkb(a["geometry"])) for a in areas if a["subtype"] in kinds and a["class"] == "land"]
    return [n for n, _ in g], [x for _, x in g], shapely.STRtree([x for _, x in g])
R = tree({"region"}, lambda a: a["region"])
D = tree({"county"}, lambda a: tidy(a["names"]["primary"]))
L = tree({"locality", "macrohood", "neighborhood"}, lambda a: a["names"]["primary"])
def inside(t, xs, ys):
    """Name of the smallest area around each point, or ""."""
    names, shapes, index = t
    got, size, todo = [""] * len(xs), [math.inf] * len(xs), collections.defaultdict(list)
    for p, k in zip(*index.query(shapely.points(xs, ys))): todo[k].append(p)          # boxes first, then the exact shape
    for k, ps in todo.items():
        g = shapes[k]; shapely.prepare(g); a = g.area
        for p, hit in zip(ps, shapely.contains_xy(g, [xs[p] for p in ps], [ys[p] for p in ps])):
            if hit and a < size[p]: got[p], size[p] = names[k], a
    return got

# ---- Overture ------------------------------------------------------------
stats, cand = collections.Counter(), []
c = duckdb.connect()
KEY = r"wine|liquor|liqour|liqou|alcohol|spirit|\bmrp\b|theka|bevco|beverage|consumerfed|brandy|whisk|beer|imfl|f\.?\s?l\.?\b|sh?ar+a+b|shrab|daa?ru|msil|madira|off\s?shop|cellar|booze|tonique|madhuloka|drops total|scotch|tipple|model shop|[^\x00-\x7F]"
rows = c.execute(f"""select names.primary, taxonomy.primary, bbox.xmin, bbox.ymin, confidence, operating_status, phones[1], addresses[1].freeform from '{raw}/places.parquet'
  where names.primary is not null and (taxonomy.primary in ('liquor_store','beer_wine_spirits_store') or regexp_matches(names.primary, '{KEY}', 'i'))""").fetchall()
# Many listings sharing one exact coordinate = a town-centre default pin, not a real position
stack = {(x, y) for x, y in c.execute(f"select round(bbox.xmin,5), round(bbox.ymin,5) from '{raw}/places.parquet' group by all having count(*) >= 5").fetchall()}
rows = [r + (st,) for r, st in zip(rows, inside(R, [r[2] for r in rows], [r[3] for r in rows])) if st]
for n, cat, x, y, cf, status, ph, ad, st in rows:
    if st in OFFICIAL or not classify(n, cat, st): continue
    if status == "permanently_closed": stats["closed"] += 1; continue
    if (round(x, 5), round(y, 5)) in stack:                          # right town, unknown street
        if cf < .3 or not STRONG.search(n): stats["default pin"] += 1; continue
        stats["default pin, kept as approximate"] += 1
        cand.append(dict(n=n, x=x, y=y, c=.1, ph="", a=ad or "", s="overture", st=st, kind="approx")); continue
    # Weakly evidenced listings are kept only when the name is plainly a liquor shop, and are marked in the app
    unsure = cf < .3
    if cf < .15 or (unsure and not STRONG.search(n)): stats["low confidence"] += 1; continue
    # A shop known only from its map category ("Emporio") needs good evidence too
    if not named(n) and cf < .5: stats["low confidence"] += 1; continue
    cand.append(dict(n=n, x=x, y=y, c=cf, ph=ph or "", a=ad or "", s="overture", st=st))
stats["overture kept"] = len(cand)

# ---- OpenStreetMap -------------------------------------------------------
els = {}
for f in osm:
    for e in json.load(open(f))["elements"]: els[e["type"], e["id"]] = e
els = [(e, e.get("center", e), e.get("tags", {})) for e in els.values()]
for (e, g, tg), st in zip(els, inside(R, [g["lon"] for _, g, _ in els], [g["lat"] for _, g, _ in els])):
    if not st or st in OFFICIAL or any(k.startswith(("disused", "abandoned")) for k in tg): continue
    n = tg.get("name:en") or tg.get("name") or "Wine shop"
    liquor = tg.get("shop") in ("alcohol", "wine")
    if not classify(n, "", st, mapped=liquor): stats["osm not a shop"] += 1; continue
    a = ", ".join(tg[k] for k in ("addr:street", "addr:suburb", "addr:city") if k in tg)
    cand.append(dict(n=n, x=g["lon"], y=g["lat"], c=1.5, ph=tg.get("phone") or tg.get("contact:phone") or "", a=a, s="osm", st=st))
    stats["osm kept"] += 1

# ---- official lists, neighbours' addresses, shops people told us about -----
for n, y, x, a, st, kind in data("official-shops.json"):
    cand.append(dict(n=n, x=x, y=y, c={"shop": 5, "unconfirmed": 4.9, "approx": .1}[kind], ph="", a=a, s="official", st=st, kind=kind))
# The position is the neighbour's ("opposite Kanchana Wine Shop"), so these are marked unconfirmed
for f, mined in (("nearby-shops.json", False), ("nearby-india.json", True)):
    N = data(f)
    for a, st in zip(N, inside(R, [a["lon"] for a in N], [a["lat"] for a in N])):
        if st and st not in OFFICIAL and st not in DRY: cand.append(dict(n=a["name"], x=a["lon"], y=a["lat"], c=.2, ph="", a=a["address"], s="nearby", st=st, mined=mined))
added = [dict(n=a["name"], x=a["lon"], y=a["lat"], c=9, ph=a.get("phone", ""), a=a.get("address", ""), s="added", st="") for a in data("added-shops.json")]

# ---- merge duplicates ----------------------------------------------------
def dist(a, b):
    return math.hypot((a["x"] - b["x"]) * math.cos(math.radians(a["y"])), a["y"] - b["y"]) * 111195
def norm(n):
    n = re.sub(r"\b(sri|shri|shree|sree|the|new)\b", "", n.lower())
    n = re.sub(r"\b(wines?|shops?|shopp?ee|stores?|liquors?|outlet|mart|centre|center|and|spirits?|bar|mrp|beer|english|foreign|off|fl|bevco|government|govt|theka|sharab|angrezi|angreji|ki|ka|dukan|kerala|state|beverages?|corporation)\b", "", n)
    return re.sub(r"[^\w]", "", n)
BEVCO = re.compile(r"\bbev", re.I)
def same(a, b):
    """a is kept already, b is the newcomer."""
    if a["s"] == b["s"] == "official": return False
    d = dist(a, b)
    if d < 1000 and a["a"] and (a["n"].lower(), a["a"].lower()) == (b["n"].lower(), b["a"].lower()): return True
    na, nb = norm(a["n"]), norm(b["n"])
    if b.get("kind") == "approx": return d < 1500                     # a real pin beats a locality name
    if b.get("mined"):                                                # only a hint, so any plausible match wins
        if not nb: return d < 400
        return d < 60 and not na or d < 1200 and difflib.SequenceMatcher(None, na, nb).ratio() > .72
    if na == nb and len(na) > 3 and a["s"] != b["s"]: return d < 500     # one source has it a little off
    if d > 250: return False
    if a["st"] == b["st"] == "IN-KL" and BEVCO.search(a["n"]) and BEVCO.search(b["n"]): return True      # two maps, one government outlet
    if not na or not nb: return d < 40
    r = difflib.SequenceMatcher(None, na, nb).ratio()
    return r > .8 or (d < 40 and (r > .6 or na in nb or nb in na)) or d < 3
def same_as_added(k, s):       # neighbours in one building are different shops, so only the name decides
    return dist(k, s) < 250 and difflib.SequenceMatcher(None, norm(k["n"]), norm(s["n"])).ratio() > .8
cand.sort(key=lambda s: -s["c"])      # official and hand-mapped points win, then highest confidence
keep, grid = [], collections.defaultdict(list)
cell = lambda s: (math.floor(s["y"] / .02), math.floor(s["x"] / .02))
for s in added + cand:
    cy, cx = cell(s)
    near = [k for i in (-1, 0, 1) for j in (-1, 0, 1) for k in grid[cy + i, cx + j]]
    m = None if s["s"] == "added" else next((k for k in near if (same_as_added if k["s"] == "added" else same)(k, s)), None)
    if m:
        m["a"] = m["a"] or (s["a"] if not s.get("mined") else "")
        stats["merged duplicates"] += 1
    else: keep.append(s); grid[cy, cx].append(s)

# ---- write ---------------------------------------------------------------
os.makedirs(out, exist_ok=True)
def dump(name, obj):
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    open(f"{out}/{name}", "w").write(text); print(name, len(text.encode()) // 1024, "KB")
squeeze = lambda s: re.sub(r"(\s|\\n)+", " ", s).strip(" ,")
keep.sort(key=lambda s: (s["y"], s["x"]))
xs, ys = [s["x"] for s in keep], [s["y"] for s in keep]
rows, by = [], collections.defaultdict(collections.Counter)
for s, area, district, st in zip(keep, inside(L, xs, ys), inside(D, xs, ys), inside(R, xs, ys)):
    n = squeeze(s["n"])
    if st == "IN-KL" and BEVCO.search(n) and not re.search("consumerfed", n, re.I): n = "Bevco"
    if s["s"] != "official" and (n.isupper() or n.islower()): n = re.sub(r"\b(Msil|Mrp|Fl|Imfl|Tasmac)\b", lambda m: m.group(0).upper(), re.sub(r"['’]S\b", "'s", n.title()))
    kind = s.get("kind") or ("unconfirmed" if s["c"] < .3 else "msil" if re.search(r"\bmsil\b", n, re.I) else "shop")
    if s["s"] == "official": area = ""                                # its own address already says where
    rows.append([n, round(s["y"], 5), round(s["x"], 5), area, district or STATES[st], squeeze(s["a"]), kind, s["s"]])
    by[st][kind] += 1
dump("shops.json", {"fields": ["name", "lat", "lon", "area", "district", "address", "kind", "source"], "rows": rows})

# Outlines of the dry states, for telling people there instead of pointing over a border
dry = {}
for k, g in zip(R[0], R[1]):
    if k not in DRY: continue
    g = shapely.simplify(g, .003)
    rings = [r for p in getattr(g, "geoms", [g]) if p.area > .002 for r in (p.exterior, *(h for h in p.interiors if shapely.Polygon(h).area > .0005))]
    dry[DRY[k]] = [[[round(x, 3), round(y, 3)] for x, y in r.coords] for r in rings]
dump("dry.json", dry)

# Area search: towns first (small), neighbourhoods in a second file
seen, towns, hoods = set(), [], []
P = c.execute(f"""select names.primary, class, subtype, region, bbox.xmin, bbox.ymin from '{raw}/divisions.parquet' where country = 'IN' and region is not null and names.primary is not null
  and subtype in ('locality','macrohood','neighborhood','microhood') and coalesce(class,'') not in ('village','hamlet')""").fetchall()
index = {}
# How built-up a spot is, so "Bandra" finds Mumbai's before a village of that name
busy = {(a, b): n for a, b, n in c.execute(f"select floor(bbox.ymin/.02)::int, floor(bbox.xmin/.02)::int, count(*) from '{raw}/places.parquet' group by all").fetchall()}
def around(a, b): return sum(busy.get((a + i, b + j), 0) for i in (-1, 0, 1) for j in (-1, 0, 1))
def weight(x, y, cls):
    return round(20 - math.log2(1 + around(math.floor(y / .02), math.floor(x / .02)))) - {"city": 9, "town": 4}.get(cls, 0)          # lower comes first
for (n, cls, sub, st, x, y), dn in zip(P, inside(D, [p[4] for p in P], [p[5] for p in P])):
    if not dn or (n, dn) in seen: continue
    seen.add((n, dn))
    where = f"{dn}, {STATES[st]}"
    (towns if cls in ("city", "town") or sub == "macrohood" else hoods).append([n, index.setdefault(where, len(index)), round(y, 3), round(x, 3), weight(x, y, cls)])
# Areas the map has no name for but businesses use in their addresses (Kothrud, Hadapsar, T. Nagar), where they sit close together
said = c.execute(f"""with a as (select trim(unnest(string_split(addresses[1].freeform, ','))) w, bbox.xmin x, bbox.ymin y from '{raw}/places.parquet' where addresses[1].freeform is not null and confidence > .3)
  select mode(w), median(x), median(y) from a where regexp_full_match(w, '[A-Z][A-Za-z .''-]{{3,28}}') and not regexp_matches(w, '(?i)\\b(rd|road|marg|street|st|lane|ln|avenue|ave|near|opp|opposite|behind|floor|shop|plot|building|complex|towers?|plaza|mall|market|baz+a+r|beside|next|above|below|main|highway|nh|gate|hospital|school|college|bank|temple|mandir|station|bus|stand|stop|chowk|circle|cir|cross|block|house|no|sector|phase|district|dist|tehsil|taluka?|post|po|village|vill|ward|room|flat|office|apartments?|society|arcade|cent(er|re)|hotel|state|india|unit|wing|park|square|junction|signal|flyover|bridge|metro|railway|petrol|pump|corporate|hub|sadak|path|sarani)\\b')
  group by upper(w), floor(y * 2), floor(x * 2) having count(*) >= 40 and mad(x) < .012 and mad(y) < .012 order by count(*) desc""").fetchall()
flat = lambda n: re.sub(r"\W", "", n.lower())
have = {(flat(n), dn) for n, dn in seen}
for (n, x, y), dn, st in zip(said, inside(D, [r[1] for r in said], [r[2] for r in said]), inside(R, [r[1] for r in said], [r[2] for r in said])):
    if not dn or not st or (flat(n), dn) in have: continue
    have.add((flat(n), dn)); stats["areas from addresses"] += 1
    towns.append([n.title() if n.isupper() and len(n) > 5 else n, index.setdefault(f"{dn}, {STATES[st]}", len(index)), round(y, 3), round(x, 3), weight(x, y, "")])
# A district whose own name is not on the map as a town (Thrissur, Gwalior): use its busiest spot
cells = [k for k, n in busy.items() if n >= 8]
xs, ys = [(b + .5) * .02 for _, b in cells], [(a + .5) * .02 for a, _ in cells]
peak = {}
for k, x, y, dn, st in zip(cells, xs, ys, inside(D, xs, ys), inside(R, xs, ys)):
    if dn and st and around(*k) > peak.get((dn, st), (0,))[0]: peak[dn, st] = (around(*k), x, y)
for (dn, st), (_, x, y) in peak.items():
    if (dn, dn) not in seen: towns.append([dn, index.setdefault(f"{dn}, {STATES[st]}", len(index)), round(y, 3), round(x, 3), weight(x, y, "city")])
for l in (towns, hoods): l.sort(key=lambda p: (p[4], p[0]))
dump("places.json", {"where": list(index), "rows": towns}); dump("hoods.json", hoods)

print(dict(stats)); print("shops", len(rows), "towns", len(towns), "neighbourhoods", len(hoods))
for st, k in sorted(by.items(), key=lambda x: -sum(x[1].values())): print(f"{STATES[st]:32}{sum(k.values()):6}", dict(k))
