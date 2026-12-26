"""Turn the shop lists state governments publish into data/official-shops.json.

usage: python3 -m pipeline.india.build_official RAW_DIR TASMAC_shops.csv CSMCL.json BEVCO_outlets.json

Tamil Nadu    TASMAC's own list, with coordinates (github.com/reclaimchennai/tasmac-ledger, opendata/shops/shops.csv)
Chhattisgarh  CSMCL's list (excise.cg.nic.in): names of localities only, so shops are placed at the locality
Kerala        Bevco's list: addresses only. Used for outlets with none on the map near them
Shops placed from a name are "approx": the app says so and searches the map instead of giving directions.
"""
import collections, csv, difflib, json, math, os, re, sys
import duckdb, pyarrow.parquet as pq, shapely
from pipeline.india.shop_rules import classify

raw, tasmac, csmcl, bevco = sys.argv[1:5]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "official-shops.json")
num = lambda s: float(s) if s else 0
km = lambda a, b: math.hypot((a[1] - b[1]) * math.cos(math.radians(a[0])), a[0] - b[0]) * 111.195
mid = lambda l: sorted(l)[len(l) // 2]
out, stats = [], collections.Counter()

# ---- Tamil Nadu ----------------------------------------------------------
R = [r for r in csv.DictReader(open(tasmac)) if r["shop_class"] in ("normal", "elite")]
taluk = collections.defaultdict(list)
for r in R:
    r["p"], r["g"] = ((num(r[k + "latitude"]), num(r[k + "longitude"])) for k in ("", "gis_"))
    if r["p"][0] > 1: taluk[r["taluk"], r["district"]].append(r["p"])
taluk = {k: (mid([a for a, _ in v]), mid([b for _, b in v])) for k, v in taluk.items()}
for r in R:
    p, g, t = r["p"], r["g"], taluk.get((r["taluk"], r["district"]))
    unsure = False
    if p[0] < 1: p = g; unsure = True
    elif g[0] > 1:
        unsure = km(p, g) > .3                                   # the two official positions disagree
        if t and km(p, t) > 25 and km(g, t) < 25: p = g
    if not (8 < p[0] < 13.7 and 76.2 < p[1] < 80.4): stats["TN no position"] += 1; continue
    a = re.sub(r"\s*,\s*", ", ", re.sub(r"\s+", " ", re.sub(r"\bpin\s*(code)?\s*[-:]*\s*", "", r["address"], flags=re.I))).strip(" ,.")
    if a.isupper(): a = a.title()
    out.append(["TASMAC " + ("Elite " if r["shop_class"] == "elite" else "") + r["shop_no"], round(p[0], 5), round(p[1], 5), a, "IN-TN", "unconfirmed" if unsure else "shop"])
    stats["TN", out[-1][5]] += 1

# ---- finding a locality by name -------------------------------------------
c = duckdb.connect()
A = [a for a in pq.read_table(f"{raw}/areas.parquet", columns=["geometry", "subtype", "region", "names"]).to_pylist() if a["region"] in ("IN-CG", "IN-KL") and a["subtype"] == "county"]
T = shapely.STRtree([shapely.from_wkb(a["geometry"]) for a in A])
def districts(pts):
    i, j = T.query(shapely.points([p[1] for p in pts], [p[0] for p in pts]), predicate="within")
    d = {int(a): A[b]["names"]["primary"] for a, b in zip(i, j)}
    return [d.get(k) for k in range(len(pts))]
def plain(s):
    s = re.sub(r"[^a-z]", "", s.lower())
    for a, b in (("w", "v"), ("ee", "i"), ("oo", "u"), ("aa", "a"), ("y", "i")): s = s.replace(a, b)
    return re.sub(r"(.)\1", r"\1", re.sub(r"(?<=[tdcbgkpsj])h", "", s))
G = c.execute(f"select names.primary, bbox.ymin, bbox.xmin, class from '{raw}/divisions.parquet' where region in ('IN-CG','IN-KL') and subtype in ('locality','macrohood','neighborhood','microhood') and names.primary is not null").fetchall()
G = [(plain(g[0]), (g[1], g[2]), g[3], d) for g, d in zip(G, districts([(g[1], g[2]) for g in G]))]
B = c.execute(f"select addresses[1].freeform || ', ' || coalesce(addresses[1].locality,''), bbox.ymin, bbox.xmin from '{raw}/places.parquet' where addresses[1].freeform is not null and bbox.xmin between 80.2 and 84.4 and bbox.ymin between 17.7 and 24.2 and confidence > .3").fetchall()
B = [(d, " " + " ".join(plain(w) for w in re.split(r"[^A-Za-z]+", b[0]) if w) + " ", (b[1], b[2])) for b, d in zip(B, districts([(b[1], b[2]) for b in B])) if d]
def from_addresses(name, ds):
    """Middle of the businesses that give this locality as their address, if they sit together."""
    q = " " + " ".join(plain(w) for w in re.split(r"[^A-Za-z]+", name) if w) + " "
    if len(q) < 6: return None
    P = [p for d, a, p in B if d in ds and q in a]
    if len(P) < 3: return None
    m = (mid([p[0] for p in P]), mid([p[1] for p in P]))
    return m if mid([km(m, p) for p in P]) < 1.2 else None
def from_map(name, ds, near=None, reach=12):
    q = plain(name)
    if len(q) < 3: return None
    pool = [g for g in G if g[3] in ds and (not near or km(near, g[1]) < reach)]
    hit = [g for g in pool if g[0] == q]
    if not hit and len(q) > 5:
        near_ = [(difflib.SequenceMatcher(None, q, g[0]).ratio(), g) for g in pool if g[0][:1] == q[0] and abs(len(g[0]) - len(q)) < 2]
        hit = [g for r, g in near_ if r >= .92]
    hit = [g for g in hit if g[2] in ("city", "town")] or hit
    if not hit or max(km(hit[0][1], h[1]) for h in hit) > 5: return None          # several villages share the name: can't tell
    return hit[0][1]

# ---- Chhattisgarh --------------------------------------------------------
D = {"Raipur 1": ["Raipur"], "Raipur 2": ["Raipur"], "Raipur 3": ["Raipur"], "Bilaspur 1": ["Bilaspur", "Gaurela-Pendra-Marwahi"], "Bilaspur 2": ["Bilaspur", "Gaurela-Pendra-Marwahi"],
     "Raigarh": ["Raigarh", "Sarangarh-Bilaigarh"], "Janjgir Champa 1": ["Janjgir-Champa", "Sakti"], "Janjgir Champa 2": ["Janjgir-Champa", "Sakti"], "Baloda Bazar": ["Baloda Bazar", "Sarangarh-Bilaigarh"],
     "Rajnandgaon": ["Rajnandgaon", "Mohla-Manpur-Ambagarh Chowki", "Khairagarh-Chhuikhadan-Gandai"], "Kanker": ["Uttar Bastar Kanker"], "Gariyaband": ["Gariaband"], "Sarguja": ["Surguja"], "Jagdalpur": ["Bastar"],
     "Koria": ["Koriya", "Manendragarh-Chirimiri-Bharatpur"]}
ZONE = {"BILASPUR": ["Korba", "Bilaspur 1", "Raigarh", "Janjgir Champa 1", "Mungeli"], "RAIPUR": ["Raipur 1", "Mahasamund", "Baloda Bazar", "Dhamtari", "Gariyaband"],
        "DURG": ["Durg", "Rajnandgaon", "Balod", "Kabirdham", "Bemetara"], "SARGUJA": ["Surajpur", "Jashpur", "Sarguja", "Balrampur", "Koria"], "BASTAR": ["Kanker", "Jagdalpur", "Bijapur", "Kondagaon", "Dantewada", "Sukma", "Narayanpur"]}
miss, seen = [], {}
for r in json.load(open(csmcl))[1:]:
    if r[5] != "FL": continue                                                    # country-liquor counters and closed shops
    ds = set(D.get(r[2], [r[2]])) if r[2] else {x for z in ZONE[r[1]] for x in D.get(z, [z])}
    n = re.sub(r"\(?\s*COMPOSIT\w*\s*\)?|\(HOME DELIVERY\)|\bC\.?\s?L\.?\s|PR[EI]MIUM|F\.?L\.?\s*SHOP|FOREIGN LIQUOR|VIDESHI MADIRA DUKAN|\bF\.?L\.?\b|\bSHOP\b|\bNEW\b|\bNO\.?\s*\d+|\d+", " ", r[4], flags=re.I)
    n = re.sub(r"\s+", " ", re.sub(r"\(\s*\)", " ", n)).strip(" .-,")
    parts = dict.fromkeys(x.strip(" .") for x in [n] + re.split(r"[(),/]| - ", n) if x.strip(" ."))
    pos = next((p for q in parts for p in (from_addresses(q, ds), from_map(q, ds)) if p), None)
    if not pos: miss.append(r[4]); continue
    label = re.sub(r"\s*\(", ", ", n).replace(")", "").title()
    if any(l == label and km(p, pos) < 2 for l, p in seen.items()): continue
    seen[label] = pos
    out.append(["Government Liquor Shop", round(pos[0], 4), round(pos[1], 4), label, "IN-CG", "approx"]); stats["CG"] += 1
print("Chhattisgarh not placed", len(miss), miss[::9])

# ---- Kerala --------------------------------------------------------------
pin = {k: (a, b) for k, a, b in c.execute(f"select addresses[1].postcode, median(bbox.ymin), median(bbox.xmin) from '{raw}/places.parquet' where addresses[1].postcode similar to '6[789][0-9]{{4}}' and bbox.ymin between 8 and 13 and bbox.xmin between 74.8 and 77.5 group by 1").fetchall()}
known = [(y, x) for n, cat, x, y in c.execute(f"select names.primary, taxonomy.primary, bbox.xmin, bbox.ymin from '{raw}/places.parquet' where names.primary is not null and bbox.ymin between 8 and 13 and bbox.xmin between 74.8 and 77.5 and (taxonomy.primary = 'liquor_store' or regexp_matches(names.primary, 'bevco|beverage|liquor|wine', 'i'))").fetchall() if classify(n, cat, "IN-KL")]
allkl = {g[3] for g in G}
for o in json.load(open(bevco))["outlets"]:
    m = re.search(r"\b(6[789]\d{4})\b", o["address"]); q = pin.get(m.group(1)) if m else None
    if not q: continue
    p = from_map(re.sub(r"\(.*", "", o["name"]), allkl, q) or q
    if min(km(p, k) for k in known) < 5: stats["KL already on the map"] += 1; continue
    out.append(["Bevco", round(p[0], 4), round(p[1], 4), o["name"], "IN-KL", "approx"]); stats["KL added"] += 1

open(OUT, "w").write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]\n")
print(dict(stats), len(out))
