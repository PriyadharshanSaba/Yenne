"""Everything any source says might be a take-away liquor shop in India. duplicates.py sorts out who is who."""
import json, os
from dataclasses import dataclass
import duckdb
from pipeline.india.shop_rules import DRY, STRONG, classify, named
from pipeline.entities import Certainty

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data")
OFFICIAL = {"IN-TN"}                     # the government's own list is complete here, so other sources are left out
KARNATAKA = (11.5, 74, 18.5, 78.6)       # its MRP outlets are often mapped as bars or plain shops, so look by name there too
KARNATAKA_NAMES = ("wines", "wine shop", "wine store", "liquor", "spirit", "mrp", "msil", "brandy")
KEYWORDS = r"wine|liquor|liqour|liqou|alcohol|spirit|\bmrp\b|theka|bevco|beverage|consumerfed|brandy|whisk|beer|imfl|f\.?\s?l\.?\b|sh?ar+a+b|shrab|daa?ru|msil|madira|off\s?shop|cellar|booze|tonique|madhuloka|drops total|scotch|tipple|model shop|[^\x00-\x7F]"

# How far a source is trusted: the more trusted entry survives when two describe one shop
ADDED, OFFICIAL_EXACT, OFFICIAL_UNSURE, HAND_MAPPED, NEIGHBOUR, LOCALITY = 9, 5, 4.9, 1.5, .2, .1


@dataclass
class Candidate:
    name: str
    lat: float
    lon: float
    region: str
    source: str
    trust: float
    address: str = ""
    certainty: Certainty | None = None   # None: judged by trust
    is_mined: bool = False               # only a hint from a neighbour's address
    hours_text: str = ""                 # as written on OpenStreetMap


def curated(name): return json.load(open(os.path.join(DATA, name)))


class CandidateCollector:
    def __init__(self, raw_dir, boundaries, stats):
        self.places, self.boundaries, self.stats = f"{raw_dir}/places.parquet", boundaries, stats

    def _regions(self, items, lon, lat): return self.boundaries.regions.name_at([lon(i) for i in items], [lat(i) for i in items])

    def from_overture(self):
        db = duckdb.connect()
        rows = db.execute(f"""select names.primary, taxonomy.primary, bbox.xmin, bbox.ymin, confidence, operating_status, addresses[1].freeform from '{self.places}'
          where names.primary is not null and (taxonomy.primary in ('liquor_store','beer_wine_spirits_store') or regexp_matches(names.primary, '{KEYWORDS}', 'i'))""").fetchall()
        # Many listings sharing one exact coordinate = a town-centre default pin, not a real position
        default_pins = set(db.execute(f"select round(bbox.xmin,5), round(bbox.ymin,5) from '{self.places}' group by all having count(*) >= 5").fetchall())
        for (name, category, lon, lat, confidence, status, address), region in zip(rows, self._regions(rows, lambda r: r[2], lambda r: r[3])):
            if not region or region in OFFICIAL or not classify(name, category, region): continue
            if status == "permanently_closed": self.stats["closed"] += 1; continue
            shop = Candidate(name, lat, lon, region, "overture", confidence, address or "")
            if (round(lon, 5), round(lat, 5)) in default_pins:                 # right town, unknown street
                if confidence < .3 or not STRONG.search(name): self.stats["default pin"] += 1; continue
                shop.trust, shop.certainty = LOCALITY, Certainty.APPROXIMATE
            # Weakly evidenced listings are kept only when the name is plainly a liquor shop, and are marked in the app.
            # A shop known only from its map category ("Emporio") needs good evidence too.
            elif confidence < .15 or (confidence < .3 and not STRONG.search(name)) or (confidence < .5 and not named(name)):
                self.stats["low confidence"] += 1; continue
            yield shop

    def from_osm(self, features):
        features = [f for f in features if self._may_be_shop(f)]
        for f, region in zip(features, self._regions(features, lambda f: f.lon, lambda f: f.lat)):
            tags = f.tags
            if not region or region in OFFICIAL or f.is_gone: continue
            name = tags.get("name:en") or tags.get("name") or "Wine shop"
            if not classify(name, "", region, mapped=self._is_liquor(f)): self.stats["osm not a shop"] += 1; continue
            address = ", ".join(tags[k] for k in ("addr:street", "addr:suburb", "addr:city") if k in tags)
            yield Candidate(name, f.lat, f.lon, region, "osm", HAND_MAPPED, address, hours_text=tags.get("opening_hours", ""))

    @staticmethod
    def _is_liquor(f): return f.tags.get("shop") in ("alcohol", "wine")

    def _may_be_shop(self, f):
        south, west, north, east = KARNATAKA
        return self._is_liquor(f) or south <= f.lat <= north and west <= f.lon <= east and any(k in f.tags.get("name", "").lower() for k in KARNATAKA_NAMES)

    def from_official_lists(self):
        kinds = {"shop": (OFFICIAL_EXACT, Certainty.EXACT), "unconfirmed": (OFFICIAL_UNSURE, Certainty.UNCONFIRMED), "approx": (LOCALITY, Certainty.APPROXIMATE)}
        for name, lat, lon, address, region, kind in curated("official-shops.json"):
            trust, certainty = kinds[kind]
            yield Candidate(name, lat, lon, region, "official", trust, address, certainty)

    def from_neighbours(self):
        """The position is the neighbour's ("opposite Kanchana Wine Shop"), so these end up unconfirmed."""
        for file, is_mined in (("nearby-shops.json", False), ("nearby-india.json", True)):
            shops = curated(file)
            for s, region in zip(shops, self._regions(shops, lambda s: s["lon"], lambda s: s["lat"])):
                if region and region not in OFFICIAL and region not in DRY:
                    yield Candidate(s["name"], s["lat"], s["lon"], region, "nearby", NEIGHBOUR, s["address"], is_mined=is_mined)

    def from_people(self):
        for s in curated("added-shops.json"): yield Candidate(s["name"], s["lat"], s["lon"], "", "added", ADDED, s.get("address", ""))
