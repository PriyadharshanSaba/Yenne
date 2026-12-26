"""data/yenne.sqlite: every country, state rule, store, opening time and area. The files the app loads are exported from it."""
import json, os, sqlite3
from pipeline.entities import Area, Basis, Certainty, CountryData, OpeningHours, Store, StoreType

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "yenne.sqlite")
SCHEMA = """
create table country (code text primary key, name text not null, time_zone text not null, rules text not null);     -- rules: JSON, as in data/regions
create table region (code text primary key, country text not null references country, name text not null, confidence text, note text, rules text not null);
create table schedule (id integer primary key, week text not null, basis text not null, unique (week, basis));       -- a week of opening hours, shared by many stores
create table opening_span (schedule integer not null references schedule, day integer not null, opens integer not null, closes integer not null,
  primary key (schedule, day, opens)) without rowid;                                                                 -- day 0 is Monday, 7 a public holiday; minutes from midnight
create table store (id integer primary key, country text not null references country, region text not null references region, city text not null, area text not null,
  name text not null, type text not null, brand text not null, lat real not null, lon real not null, address text not null, certainty text not null,
  schedule integer references schedule, source text not null);                                                       -- no schedule: the hours the region permits
create table area (id integer primary key, country text not null references country, name text not null, within text not null, lat real not null, lon real not null,
  weight integer not null, is_town integer not null);
create table dry_outline (country text not null references country, name text not null, rings text not null, primary key (country, name));
create table country_outline (country text primary key references country, rings text not null);                      -- a little wide of the border
create index store_by_place on store (country, region, city);
create view store_hours as select s.id, s.name, s.city, s.region, o.day, printf('%02d:%02d', o.opens / 60, o.opens % 60) as opens,
  printf('%02d:%02d', o.closes / 60 % 24, o.closes % 60) as closes, w.basis from store s join schedule w on w.id = s.schedule join opening_span o on o.schedule = w.id;
"""
STORE_COLUMNS = "country, region, city, area, name, type, brand, lat, lon, address, certainty, schedule, source"


def _json(value): return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


class Database:
    def __init__(self, path=PATH):
        self.path = path

    def save(self, countries):
        """Replaces the whole database. Written beside the old one first, so a failure leaves that untouched."""
        fresh = self.path + ".new"
        if os.path.exists(fresh): os.remove(fresh)
        connection = sqlite3.connect(fresh)
        connection.executescript(SCHEMA)
        with connection:
            for country in countries: self._save_country(connection, country)
        connection.execute("vacuum"); connection.close()
        os.replace(fresh, self.path)

    def _save_country(self, db, data):
        rules, code = data.rules, data.rules["code"]
        db.execute("insert into country values (?, ?, ?, ?)", (code, rules["name"], rules["timeZone"], _json({k: v for k, v in rules.items() if k != "regions"})))
        db.executemany("insert into region values (?, ?, ?, ?, ?, ?)", [(r["code"], code, r["name"], r.get("confidence"), r.get("note"), _json(r)) for r in rules["regions"]])
        stores = sorted(data.stores, key=lambda s: (s.lat, s.lon, s.name))
        schedules = {h: self._schedule_id(db, h) for h in sorted({s.hours for s in stores if s.hours}, key=lambda h: (h.week, h.basis.value))}
        db.executemany(f"insert into store ({STORE_COLUMNS}) values ({','.join('?' * 13)})",
                       [(code, s.region, s.city, s.area, s.name, s.type.value, s.brand, s.lat, s.lon, s.address, s.certainty.value, schedules.get(s.hours), s.source) for s in stores])
        db.executemany("insert into area (country, name, within, lat, lon, weight, is_town) values (?, ?, ?, ?, ?, ?, ?)",
                       [(code, a.name, a.within, a.lat, a.lon, a.weight, a.is_town) for a in sorted(data.areas, key=lambda a: (not a.is_town, a.weight, a.name, a.within, a.lat))])
        db.executemany("insert into dry_outline values (?, ?, ?)", [(code, name, _json(rings)) for name, rings in data.dry_outlines.items()])
        db.execute("insert into country_outline values (?, ?)", (code, _json(data.outline)))

    def _schedule_id(self, db, hours):
        known = db.execute("select id from schedule where week = ? and basis = ?", (hours.week, hours.basis.value)).fetchone()
        if known: return known[0]
        new = db.execute("insert into schedule (week, basis) values (?, ?)", (hours.week, hours.basis.value)).lastrowid
        db.executemany("insert into opening_span values (?, ?, ?, ?)", [(new, day, *map(int, span.split("-"))) for day, spans in enumerate(hours.week.split("|")) for span in spans.split(",") if span])
        return new

    def load(self):
        """The countries as they were saved."""
        db = sqlite3.connect(f"file:{self.path}?mode=ro", uri=True)
        try: return [self._load_country(db, code, json.loads(rules)) for code, rules in db.execute("select code, rules from country order by rowid").fetchall()]
        finally: db.close()

    def _load_country(self, db, code, rules):
        schedules = {i: OpeningHours(week, Basis(basis)) for i, week, basis in db.execute("select * from schedule")}
        stores = [Store(country=c, region=r, city=city, area=area, name=name, type=StoreType(kind), brand=brand, lat=lat, lon=lon, address=address, certainty=Certainty(certainty),
                        hours=schedules.get(schedule), source=source)
                  for c, r, city, area, name, kind, brand, lat, lon, address, certainty, schedule, source in db.execute(f"select {STORE_COLUMNS} from store where country = ? order by id", (code,))]
        areas = [Area(*row[:5], bool(row[5])) for row in db.execute("select name, within, lat, lon, weight, is_town from area where country = ? order by id", (code,))]
        regions = [json.loads(r) for r, in db.execute("select rules from region where country = ? order by rowid", (code,))]
        outlines = {name: json.loads(rings) for name, rings in db.execute("select name, rings from dry_outline where country = ? order by rowid", (code,))}
        outline, = db.execute("select rings from country_outline where country = ?", (code,)).fetchone()
        return CountryData({**rules, "regions": regions}, stores, areas, outlines, json.loads(outline))
