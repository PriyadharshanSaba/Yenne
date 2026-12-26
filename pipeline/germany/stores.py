"""Builds Germany's stores."""
import re
import duckdb
from pipeline.germany import store_rules
from pipeline.entities import Certainty, StoreType
from pipeline.mapped_stores import NeighbourGrid, build_mapped_stores, metres
from pipeline.sources.osm import read_features
from pipeline.usual_hours import fill_in_usual_hours

CITY_STATES = {"DE-BE": "Berlin", "DE-HH": "Hamburg"}
JOINT_ADMINISTRATION = re.compile(r"^v?(VVG|VG|GVV)\b|\bVGem\b|gemeinschaft|verband|^Amt |^Samtgemeinde|^Verbandsgemeinde|^Gemeinsame|gemeindefreies", re.I)


class Whereabouts:
    """State, city and neighbourhood of a point."""
    def __init__(self, raw_dir, boundaries):
        towns = {n for n, in duckdb.connect().execute(f"select names.primary from '{raw_dir}/divisions.parquet' where country = 'DE' and subtype = 'locality' and class in ('city','town')").fetchall()}
        is_place = lambda a: not JOINT_ADMINISTRATION.search(a["names"]["primary"])
        self.regions, self.region_names = boundaries.regions, boundaries.region_names
        self.city_districts = boundaries.layer({"county"}, keep=lambda a: a["names"]["primary"] in towns)      # cities that are a district of their own
        self.municipalities = boundaries.layer({"locality"}, keep=is_place)
        self.districts = boundaries.layer({"county"})
        self.quarters = boundaries.layer({"locality", "macrohood", "neighborhood"}, keep=is_place)

    def find(self, lons, lats):
        for region, city_district, district, municipality, quarter in zip(self.regions.name_at(lons, lats), self.city_districts.name_at(lons, lats), self.districts.name_at(lons, lats),
                                                                          self.municipalities.name_at(lons, lats, largest=True), self.quarters.name_at(lons, lats)):
            city = CITY_STATES.get(region) or city_district or municipality or district or self.region_names.get(region, "")     # some land belongs to no town
            yield region, city, "" if quarter == city else quarter


def address_of(tags): return " ".join(tags[k] for k in ("addr:street", "addr:housenumber") if k in tags)


def build_stores(raw_dir, osm_file, boundaries, stats):
    stores = build_mapped_stores(read_features(osm_file), "de", store_rules, Whereabouts(raw_dir, boundaries), stats, address_of)
    stores = with_station_shops_joined(stores, stats)
    for s in stores:
        if is_doubtful(s): s.certainty = Certainty.UNCONFIRMED; stats["unconfirmed"] += 1
    fill_in_usual_hours(stores)
    return stores


def is_doubtful(store):
    """A kiosk without name or hours may sell only newspapers, or be gone."""
    return store.type is StoreType.KIOSK and not store.hours and store.name == store_rules.GENERIC_NAME[StoreType.KIOSK]


def with_station_shops_joined(stores, stats):
    """A petrol station's shop is often mapped on its own. It is one store, and the shop's hours are the ones that count."""
    shops = NeighbourGrid(s for s in stores if s.type in (StoreType.CONVENIENCE, StoreType.KIOSK))
    joined = set()
    for station in (s for s in stores if s.type is StoreType.PETROL_STATION):
        label = (station.brand or station.name).lower()
        for shop in shops.around(station):
            if id(shop) not in joined and metres(shop, station) < 60 and (label in f"{shop.name} {shop.brand}".lower() or shop.name in store_rules.GENERIC_NAME.values()):
                station.hours = shop.hours or station.hours
                joined.add(id(shop)); stats["station shops joined"] += 1
    return [s for s in stores if id(s) not in joined]
