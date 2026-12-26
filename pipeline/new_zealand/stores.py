"""Builds New Zealand's stores: OpenStreetMap first, then the bottle stores that only Overture knows."""
import difflib, itertools, re
import duckdb
from pipeline.mapped_stores import NeighbourGrid, build_mapped_stores, metres
from pipeline.new_zealand import store_rules
from pipeline.sources.osm import read_features
from pipeline.entities import Store, StoreType
from pipeline.usual_hours import fill_in_usual_hours

SURE = .8                                # Overture's confidence that a place exists
LIQUOR = {StoreType.LIQUOR_SHOP, StoreType.WINE_SHOP}
FILLER = re.compile(r"\b(the|liquou?r|store|shop|centre|center|wines?|spirits?|beers?|and|bottle)\b|[^\w]", re.I)


class Whereabouts:
    """Council, town and suburb of a point. Rules differ by council, so councils are the regions here."""
    def __init__(self, boundaries, rules):
        self.councils = {r["boundary"]: r for r in rules["regions"]}
        self.regions, self.boards = boundaries.regions, boundaries.layer({"county"})
        self.towns, self.suburbs = boundaries.layer({"locality"}), boundaries.layer({"macrohood", "locality"})

    def council_of(self, region, board): return self.councils.get("Auckland" if region == "NZ-AUK" else board)

    def find(self, lons, lats):
        for region, board, town, suburb in zip(self.regions.name_at(lons, lats), self.boards.name_at(lons, lats), self.towns.name_at(lons, lats, largest=True), self.suburbs.name_at(lons, lats)):
            council = self.council_of(region, board)
            if not council: yield "", "", ""; continue
            is_city = council["boundary"] == "Auckland" or board.endswith(" City")
            city = council["name"] if is_city else town or suburb or council["name"]
            yield council["code"], city, "" if suburb == city else suburb

    def under_trust(self, stores):
        lons, lats = [s.lon for s in stores], [s.lat for s in stores]
        return [store_rules.is_under_trust(board, town, lon) for board, town, lon in zip(self.boards.name_at(lons, lats), self.towns.name_at(lons, lats), lons)]


def overture_bottle_stores(raw_dir, whereabouts):
    rows = duckdb.connect().execute(f"""select names.primary, bbox.ymin, bbox.xmin, addresses[1].freeform from '{raw_dir}/places.parquet'
      where taxonomy.primary in ('liquor_store', 'beer_wine_spirits_store') and confidence >= {SURE} and names.primary is not null
      and coalesce(operating_status, 'open') != 'permanently_closed' order by confidence desc, id""").fetchall()
    rows = [r for r in rows if store_rules.BOTTLE_STORE.search(r[0]) and not store_rules.NOT_A_STORE.search(r[0])]
    for (name, lat, lon, address), (region, city, area) in zip(rows, whereabouts.find([r[2] for r in rows], [r[1] for r in rows])):
        if region: yield Store(name=name.strip(), lat=round(lat, 5), lon=round(lon, 5), type=StoreType.LIQUOR_SHOP, country="nz", region=region, city=city, area=area, address=street_of(address or "", {area, city}), source="overture")


def street_of(address, places):
    """Overture's addresses often end in the suburb, postcode and city, which the store already has."""
    street, *rest = [part.strip() for part in address.split(",")]
    kept = itertools.takewhile(lambda part: part not in places and not re.search(r"\b\d{4}$", part), rest)
    return ", ".join([street, *kept])


def is_same(a, b):
    """Two maps rarely agree to the metre, and bottle stores seldom stand side by side."""
    distance, names = metres(a, b), [FILLER.sub("", s.name.lower()) for s in (a, b)]
    return distance < 80 or distance < 400 and difflib.SequenceMatcher(None, *names).ratio() > .7


def build_stores(raw_dir, osm_file, boundaries, rules, stats):
    whereabouts = Whereabouts(boundaries, rules)
    stores = build_mapped_stores(read_features(osm_file), "nz", store_rules, whereabouts, stats)
    grid = NeighbourGrid(s for s in stores if s.type in LIQUOR)
    for candidate in overture_bottle_stores(raw_dir, whereabouts):
        if any(is_same(candidate, s) for s in grid.around(candidate)): stats["overture, already known"] += 1; continue
        stats["added from overture"] += 1
        stores.append(candidate); grid.add(candidate)
    allowed = [s for s, trust in zip(stores, whereabouts.under_trust(stores)) if not (trust and s.type is StoreType.SUPERMARKET)]
    stats["supermarkets in trust areas left out"] = len(stores) - len(allowed)
    fill_in_usual_hours(allowed)
    return allowed
