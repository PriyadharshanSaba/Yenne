"""Decides when two entries describe the same shop, and keeps the more trusted one."""
import collections, difflib, math, re
from pipeline.entities import Certainty

BEVCO = re.compile(r"\bbev", re.I)
FILLER = re.compile(r"\b(sri|shri|shree|sree|the|new)\b")
GENERIC = re.compile(r"\b(wines?|shops?|shopp?ee|stores?|liquors?|outlet|mart|centre|center|and|spirits?|bar|mrp|beer|english|foreign|off|fl|bevco|government|govt|theka|sharab|angrezi|angreji|ki|ka|dukan|kerala|state|beverages?|corporation)\b")
CELL = .02                               # degrees; no two entries farther apart than one cell are compared


def metres(a, b): return math.hypot((a.lon - b.lon) * math.cos(math.radians(a.lat)), a.lat - b.lat) * 111195
def own_name(name): return re.sub(r"[^\w]", "", GENERIC.sub("", FILLER.sub("", name.lower())))
def likeness(a, b): return difflib.SequenceMatcher(None, a, b).ratio()


def is_same(kept, new):
    if kept.source == "added":           # neighbours in one building are different shops, so only the name decides
        return metres(kept, new) < 250 and likeness(own_name(kept.name), own_name(new.name)) > .8
    if kept.source == new.source == "official": return False
    d, a, b = metres(kept, new), own_name(kept.name), own_name(new.name)
    if d < 1000 and kept.address and (kept.name.lower(), kept.address.lower()) == (new.name.lower(), new.address.lower()): return True
    if new.certainty is Certainty.APPROXIMATE: return d < 1500                            # a real pin beats a locality name
    if new.is_mined:                     # only a hint, so any plausible match wins
        if not b: return d < 400
        return d < 60 and not a or d < 1200 and likeness(a, b) > .72
    if a == b and len(a) > 3 and kept.source != new.source: return d < 500                # one source has it a little off
    if d > 250: return False
    if kept.region == new.region == "IN-KL" and BEVCO.search(kept.name) and BEVCO.search(new.name): return True      # two maps, one government outlet
    if not a or not b: return d < 40
    r = likeness(a, b)
    return r > .8 or (d < 40 and (r > .6 or a in b or b in a)) or d < 3


def merge(added, candidates, stats):
    """Shops people told us about always stay. Among the rest the most trusted comes first."""
    kept, grid = [], collections.defaultdict(list)
    for shop in [*added, *sorted(candidates, key=lambda c: -c.trust)]:
        row, column = math.floor(shop.lat / CELL), math.floor(shop.lon / CELL)
        around = (k for i in (-1, 0, 1) for j in (-1, 0, 1) for k in grid[row + i, column + j])
        twin = None if shop.source == "added" else next((k for k in around if is_same(k, shop)), None)
        if twin:
            if not shop.is_mined: twin.address = twin.address or shop.address
            twin.hours_text = twin.hours_text or shop.hours_text
            stats["merged duplicates"] += 1
        else: kept.append(shop); grid[row, column].append(shop)
    return kept
