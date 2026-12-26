"""Stores from OpenStreetMap, for countries where the map's own tags say what a store is."""
import collections, math
from pipeline.sources.opening_hours import parse_all
from pipeline.entities import Store


def metres(a, b): return math.hypot((a.lon - b.lon) * math.cos(math.radians(a.lat)), a.lat - b.lat) * 111195
def address_of(tags): return " ".join(tags[k] for k in ("addr:housenumber", "addr:street") if k in tags)


def build_mapped_stores(features, country, rules, whereabouts, stats, format_address=address_of):
    """rules: a module with type_of(tags) and name_of(tags, type). whereabouts.find(lons, lats) gives (state, city, area) of each point."""
    found = [(f, kind) for f in features if not f.is_gone and (kind := rules.type_of(f.tags))]
    hours = parse_all(f.tags.get("opening_hours") for f, _ in found)
    stores = []
    for (f, kind), (region, city, area) in zip(found, whereabouts.find([f.lon for f, _ in found], [f.lat for f, _ in found])):
        if not region: continue                                       # across the border
        text = f.tags.get("opening_hours")
        stats["with listed hours" if text in hours else "with hours no plain week can express" if text else "without hours"] += 1
        stores.append(Store(name=rules.name_of(f.tags, kind), lat=round(f.lat, 5), lon=round(f.lon, 5), type=kind, country=country, region=region, city=city, area=area,
                            address=format_address(f.tags), brand=f.tags.get("brand", ""), hours=hours.get(text), source="osm"))
    return without_doubles(stores, stats)


def without_doubles(stores, stats):
    """A store drawn both as a point and as a building appears twice: keep the one with hours."""
    kept, seen = [], collections.defaultdict(list)
    for s in sorted(stores, key=lambda s: (s.hours is None, not s.address)):
        twins = seen[s.type, (s.brand or s.name).lower()]
        if any(metres(s, t) < 40 for t in twins): stats["mapped twice"] += 1; continue
        twins.append(s); kept.append(s)
    return kept


class NeighbourGrid:
    """Finds the stores near a point without looking at all of them."""
    CELL = .01                           # degrees, more than 400 m anywhere the app covers

    def __init__(self, stores):
        self.cells = collections.defaultdict(list)
        for s in stores: self.add(s)
    def _cell(self, s): return math.floor(s.lat / self.CELL), math.floor(s.lon / self.CELL)
    def add(self, store): self.cells[self._cell(store)].append(store)
    def around(self, store):
        row, column = self._cell(store)
        return (s for i in (-1, 0, 1) for j in (-1, 0, 1) for s in self.cells[row + i, column + j])
