"""Builds India's stores."""
import json, re
import shapely
from pipeline.india.candidates import CandidateCollector
from pipeline.india.duplicates import BEVCO, merge
from pipeline.india.shop_rules import DRY
from pipeline.sources.opening_hours import parse_all
from pipeline.sources.osm import read_features
from pipeline.entities import Certainty, Store, StoreType

RENAME = {"Shimoga": "Shivamogga", "Surat (Gujarat)": "Surat"}
UPPER = re.compile(r"\b(Msil|Mrp|Fl|Imfl|Tasmac)\b")


def district_name(area):
    name = area["names"]["primary"]
    return RENAME.get(name, re.sub(r"\s+district$", "", name, flags=re.I))

def squeeze(text): return re.sub(r"(\s|\\n)+", " ", text).strip(" ,")

def display_name(shop, region):
    name = squeeze(shop.name)
    if region == "IN-KL" and BEVCO.search(name) and not re.search("consumerfed", name, re.I): name = "Bevco"
    if shop.source != "official" and (name.isupper() or name.islower()):
        name = UPPER.sub(lambda m: m.group(0).upper(), re.sub(r"['’]S\b", "'s", name.title()))
    return name

def type_of(name):
    if re.search(r"\bmsil\b", name, re.I): return StoreType.MRP_OUTLET
    if re.search(r"^(TASMAC|Bevco|Government)\b|consumerfed", name, re.I): return StoreType.GOVERNMENT
    return StoreType.WINE_SHOP


def build_stores(raw_dir, osm_file, boundaries, stats):
    collector = CandidateCollector(raw_dir, boundaries, stats)
    candidates = [*collector.from_overture(), *collector.from_osm(read_features(osm_file)), *collector.from_official_lists(), *collector.from_neighbours()]
    shops = sorted(merge([*collector.from_people()], candidates, stats), key=lambda s: (s.lat, s.lon))
    hours = parse_all(s.hours_text for s in shops)
    lons, lats = [s.lon for s in shops], [s.lat for s in shops]
    areas = boundaries.layer({"locality", "macrohood", "neighborhood"}).name_at(lons, lats)
    districts = boundaries.layer({"county"}, district_name).name_at(lons, lats)
    for shop, area, district, region in zip(shops, areas, districts, boundaries.regions.name_at(lons, lats)):
        name = display_name(shop, region)
        yield Store(name=name, lat=round(shop.lat, 5), lon=round(shop.lon, 5), type=type_of(name), country="in", region=region,
                    city=district or boundaries.region_names[region], area="" if shop.source == "official" else area,       # an official address already says where
                    address=squeeze(shop.address), certainty=shop.certainty or (Certainty.UNCONFIRMED if shop.trust < .3 else Certainty.EXACT),
                    hours=hours.get(shop.hours_text), source=shop.source)


def dry_outlines(boundaries):
    """Outlines of the dry states, for telling people there instead of pointing over a border."""
    outlines = {}
    for region, shape in zip(boundaries.regions.names, boundaries.regions.shapes):
        if region not in DRY: continue
        shape = shapely.simplify(shape, .003)
        rings = [r for p in getattr(shape, "geoms", [shape]) if p.area > .002 for r in (p.exterior, *(h for h in p.interiors if shapely.Polygon(h).area > .0005))]
        outlines[DRY[region]] = [[[round(x, 3), round(y, 3)] for x, y in r.coords] for r in rings]
    return outlines
