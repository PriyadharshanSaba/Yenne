"""Turns raw open data into the database, and the database into the files the app ships.

usage: python3 -m pipeline.build RAW_DIR OSM_DIR [OUT_DIR]

RAW_DIR  in/, de/ and nz/ from sources/fetch_overture.py
OSM_DIR  in.geojsonseq, de.geojsonseq and nz.geojsonseq from sources/extract_osm.sh
"""
import collections, dataclasses, json, os, sys
from concurrent.futures import ProcessPoolExecutor
from pipeline.areas import AreaIndex
from pipeline.boundaries import Boundaries
from pipeline.database import Database
from pipeline.entities import Basis, CountryData
from pipeline.export import export
from pipeline.germany import stores as germany
from pipeline.india import stores as india
from pipeline.new_zealand import stores as new_zealand

RULES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "regions")


def build_india(rules, raw, osm, boundaries, stats):
    stores = list(india.build_stores(raw, osm, boundaries, stats))
    index = AreaIndex(raw, "in", boundaries, boundaries.layer({"county"}, india.district_name), boundaries.region_names)
    index.add_mapped(); index.add_from_addresses(); index.add_district_centres()
    return CountryData(rules, stores, index.areas, india.dry_outlines(boundaries))

def build_germany(rules, raw, osm, boundaries, stats):
    stores = germany.build_stores(raw, osm, boundaries, stats)
    index = AreaIndex(raw, "de", boundaries, boundaries.layer({"county"}), {r["code"]: r["name"] for r in rules["regions"]})
    index.add_mapped(skip=("hamlet",))
    return CountryData(rules, stores, index.areas)

def build_new_zealand(rules, raw, osm, boundaries, stats):
    stores = new_zealand.build_stores(raw, osm, boundaries, rules, stats)
    councils = {r["boundary"]: r["name"] for r in rules["regions"]}
    council = lambda area: councils.get(area["names"]["primary"]) or area["names"]["primary"].removesuffix(" Local Board Area")
    index = AreaIndex(raw, "nz", boundaries, boundaries.layer({"county"}, council), boundaries.region_names)
    index.add_mapped(skip=())
    return CountryData(rules, stores, index.areas)

BUILDERS = {"in": build_india, "de": build_germany, "nz": build_new_zealand}


def build_country(code, raw, osm):
    with open(f"{RULES}/{code}.json") as file: rules = json.load(file)
    boundaries, stats = Boundaries(raw, code), collections.Counter()
    data = BUILDERS[code](rules, raw, osm, boundaries, stats)
    unknown = {s.region for s in data.stores} - {r["code"] for r in rules["regions"]}
    if unknown: raise SystemExit(f"data/regions/{code}.json has no rules for {sorted(unknown)}")
    report(data, stats)
    return dataclasses.replace(data, outline=boundaries.country_outline())

def report(data, stats):
    listed = sum(s.hours is not None and s.hours.basis is Basis.LISTED for s in data.stores)
    count = lambda key: dict(collections.Counter(map(key, data.stores)).most_common())
    print(f"""{data.rules['name']}: {len(data.stores)} stores, {len(data.areas)} areas, hours listed for {listed} ({listed / len(data.stores):.0%})
  {dict(stats)}
  {count(lambda s: s.type.value)} {count(lambda s: s.source)}
  {count(lambda s: s.region)}""", flush=True)


def main(raw_dir, osm_dir, out="docs/data"):
    with ProcessPoolExecutor(len(BUILDERS)) as pool:
        jobs = [pool.submit(build_country, code, f"{raw_dir}/{code}", f"{osm_dir}/{code}.geojsonseq") for code in BUILDERS]
        countries = [job.result() for job in jobs]
    database = Database()
    database.save(countries)
    export(database.load(), out)


if __name__ == "__main__": main(*sys.argv[1:])
