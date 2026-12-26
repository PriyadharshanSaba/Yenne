"""Writes the files the app loads, from the database.

usage: python3 -m pipeline.export [OUT_DIR]
"""
import collections, json, math, os, shutil, sys
from pipeline.database import Database

FIELDS = ["name", "type", "lat", "lon", "area", "city", "region", "address", "certainty", "hours"]
TILE = {"in": 1, "de": .5, "nz": 1}      # degrees; Germany is denser
OUT = "docs/data"
PRIVATE = ("confidence", "note", "boundary")       # about where the rules come from; the app has no use for them


def write(path, value):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as file: file.write(json.dumps(value, ensure_ascii=False, separators=(",", ":")))


def export(countries, out):
    write_stores(out, {c.rules["code"]: c.stores for c in countries})
    write(f"{out}/countries.json", [{**c.rules, "regions": [{k: v for k, v in r.items() if k not in PRIVATE} for r in c.rules["regions"]]} for c in countries])
    write(f"{out}/dry.json", {name: rings for c in countries for name, rings in c.dry_outlines.items()})
    write(f"{out}/borders.json", {c.rules["code"]: c.outline for c in countries})
    for c in countries:
        for kind, areas in (("towns", [a for a in c.areas if a.is_town]), ("hoods", [a for a in c.areas if not a.is_town])):
            if areas: write_areas(f"{out}/areas/{c.rules['code']}-{kind}.json", areas)


def write_stores(out, stores_by_country):
    """One file per map tile, so a phone loads only what is near it."""
    shutil.rmtree(f"{out}/stores", ignore_errors=True)
    index = {}
    for country, stores in stores_by_country.items():
        size, tiles = TILE[country], collections.defaultdict(list)
        for s in sorted(stores, key=lambda s: (s.lat, s.lon, s.name)): tiles[math.floor(s.lat / size), math.floor(s.lon / size)].append(s)
        for (row, column), group in tiles.items(): write(f"{out}/stores/{country}/{row}_{column}.json", _tile(group))
        index[country] = {"size": size, "tiles": [f"{r}_{c}" for r, c in sorted(tiles)]}
    write(f"{out}/stores/index.json", index)

def _tile(stores):
    """Opening hours repeat a lot, so each file lists them once and its rows point there."""
    hours, rows = {}, []
    for s in stores:
        entry = None if s.hours is None else hours.setdefault((_shorten(s.hours.week), s.hours.basis.value), len(hours))
        rows.append([s.name, s.type.value, s.lat, s.lon, s.area, s.city, s.region, s.address, s.certainty.value, entry])
    return {"fields": FIELDS, "hours": list(hours), "rows": rows}

def _shorten(week):
    """The same hours every day are written once."""
    days = week.split("|")
    return days[0] if days[0] and len(set(days)) == 1 else week


def write_areas(path, areas):
    where = {}
    write(path, {"rows": [[a.name, where.setdefault(a.within, len(where)), a.lat, a.lon, a.weight] for a in areas], "where": list(where)})


if __name__ == "__main__": export(Database().load(), sys.argv[1] if len(sys.argv) > 1 else OUT)
