"""Find shops no map lists, from neighbours that use them as a landmark ("opposite Jude Wine Shop").

usage: python3 -m pipeline.india.mine_nearby RAW_DIR OUT.json

The position is the neighbour's, so the app marks these unconfirmed.
Karnataka's were checked by hand and stay in data/nearby-shops.json; this covers the other states.
"""
import collections, difflib, json, math, re, sys
import duckdb, pyarrow.parquet as pq, shapely
from pipeline.india.shop_rules import DRY, NOT, classify

raw, out = sys.argv[1:3]
SHOP = r"""(?:liquor\s+(?:shop|store|mart|point|vault|embassy|warehouse|land|world)|wine\s?(?:n|and|&)\s?beer\s+shop|wine\s*(?:shop|store|mart|world|land|cent(?:er|re))(?!pe)|wines\b|beer\s*shop(?:p?ee?)?
  |f\.?\s?l\.?,?\s*off\s*shop|off\s*shop|mrp\s+(?:shop|outlet|bar)|bevco(?:\s+outlet)?|(?:kerala\s+state\s+)?beverages?\s+(?:outlet|corporation)|angre[zj]i\s+sh?ar+a+b(?:\s+(?:ki\s+)?du[ck]aa?n)?|daa?ru\s+ka\s+theka|liquor(?=\s*(?:,|$)))"""
REL = r"(near(?:\s?by)?|nr\.?|opp(?:osite|os|\.|r)?(?:\s+(?:to|of))?|next\s+to|besides?|adj(?:acent|oining)?\.?(?:\s+to)?|above|below|under|behind|in\s?front\s+of|infront\s+of|close\s+to|side\s+to)"
HIT = re.compile(rf"\b{REL}[\s:.]+((?:[\w.&'’]+\s+){{0,4}}?{SHOP})", re.I | re.X)
WORD = {"nea": "Near", "nr": "Near", "clo": "Near", "opp": "Opposite", "nex": "Next to", "bes": "Next to", "adj": "Next to", "sid": "Next to", "abo": "Below", "bel": "Above", "und": "Above", "beh": "Behind", "in ": "Opposite", "inf": "Opposite"}
BAD = re.compile(r"\bold\b|\bdine\b|chai|coffee|\broad\b|\brd\b|\bgodown|\bhotel\b|\bbank\b|\batm\b|temple|\bbus\b|station|building|complex|sula|four seasons|vidarbha|\bdesh?i\b|market", re.I)
GENERIC = re.compile(r"^(the|a|an|me|govt|gov|government|premium|primium|english|only|near|of|to|new|wine|beer|liquor|and|n|&|shop|store|fl|off|bevco|beverages?|outlet|corporation|kerala|state|angre[zj]i|sh?ar+a+b|ki|ka|du[ck]aa?n|daa?ru|theka|\W)+$", re.I)

c = duckdb.connect()
rows = c.execute(f"""select names.primary n, taxonomy.primary cat, bbox.xmin x, bbox.ymin y, confidence cf, addresses[1].freeform a
  from '{raw}/places.parquet' where coalesce(operating_status,'open') != 'permanently_closed' and confidence >= .3
  and regexp_matches(addresses[1].freeform, 'wine|liquor|beer|off\\s*shop|\\bmrp\\b|bevco|beverage|angre[zj]i|daa?ru ka', 'i')""").fetchall()
stack = {(x, y) for x, y in c.execute(f"select round(bbox.xmin,5), round(bbox.ymin,5) from '{raw}/places.parquet' group by all having count(*) >= 5").fetchall()}
A = [a for a in pq.read_table(f"{raw}/areas.parquet", columns=["geometry", "subtype", "class", "region", "country"]).to_pylist() if a["country"] == "IN" and a["subtype"] == "region" and a["class"] == "land" and a["region"]]
T = shapely.STRtree([shapely.from_wkb(a["geometry"]) for a in A])
i, j = T.query(shapely.points([r[2] for r in rows], [r[3] for r in rows]), predicate="within")
state = {int(p): A[q]["region"] for p, q in zip(i, j)}

found, stats = [], collections.Counter()
for k, (n, cat, x, y, cf, a) in enumerate(rows):
    st = state.get(k)
    if not n or not st or st in DRY or st == "IN-KA" or st == "IN-TN": continue      # Tamil Nadu has a complete official list
    if classify(n, cat, st): continue                                                 # the shop itself
    m = HIT.search(re.sub(r"\s+", " ", a))
    if not m: continue
    name = re.sub(r"^(the|to|of|a|old)\s+", "", m.group(2).strip(" .,'"), flags=re.I)
    # keep only the shop from "Himalaya Store infront of Wine Shop" or "Kolekar Hospital & Sarika Wines"
    name = re.split(r"\b(?:next to|in\s?front of|opposite|opp|near|lane of|or|at)\b\s*", name, flags=re.I)[-1] or name
    name = re.sub(r"^.*?(?:\s+and|\s*&)\s+(?=[\w.]+\s+wines\b)", "", name, flags=re.I)
    if BAD.search(m.group(0)): stats["not a shop"] += 1; continue
    if NOT.search(name): stats["not a shop"] += 1; continue
    if (round(x, 5), round(y, 5)) in stack: stats["default pin"] += 1; continue
    if GENERIC.match(name): name = "Beer Shop" if re.search(r"^\W*beer", name, re.I) else "Bevco" if st == "IN-KL" else "Wine Shop"
    if name == "Beer Shop" and st not in ("IN-UP", "IN-MH", "IN-RJ"): name = "Wine Shop"
    host = re.split(r"\s+[-|–(]\s*|,|\s*\|", n.strip())[0].strip()[:40]
    rel = WORD[next(w for w in WORD if m.group(1).lower().startswith(w))]
    name = re.sub(r"[A-Za-z][\w'’]*", lambda w: w.group(0).upper() if len(w.group(0)) < 4 and (w.group(0).isupper() or not re.search("[aeiou]", w.group(0), re.I)) else w.group(0)[0].upper() + w.group(0)[1:].lower(), name)
    found.append(dict(name=re.sub(r"\bFl\b", "FL", name), lat=round(y, 6), lon=round(x, 6), address=f"{rel} {host}", state=st, close=rel != "Near", cf=cf))

def far(a, b): return math.hypot((a["lon"] - b["lon"]) * math.cos(math.radians(a["lat"])), a["lat"] - b["lat"]) * 111195
key = lambda n: re.sub(r"\W|wines?|shop(ee|pee)?|store|mart|liquors?|beer", "", n.lower())
keep = []
# The neighbour next door gives a better position than one that is merely "near"
for f in sorted(found, key=lambda f: (not f["close"], -f["cf"])):
    if any(far(f, k) < 1200 and difflib.SequenceMatcher(None, key(f["name"]), key(k["name"])).ratio() > .72 for k in keep): stats["said twice"] += 1; continue
    keep.append(f)
json.dump([{k: f[k] for k in ("name", "lat", "lon", "address")} for f in keep], open(out, "w"), ensure_ascii=False, indent=0)
print(dict(stats)); print("found", len(keep), collections.Counter(f["state"][3:] for f in keep).most_common())
if len(sys.argv) > 3: print([(f["name"], f["address"], f["state"][3:]) for f in keep])
