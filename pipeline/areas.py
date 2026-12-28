"""Towns and neighbourhoods for the area search."""
import collections, math, re
import duckdb
from pipeline.entities import Area

CELL = .02                               # degrees
STREET_WORDS = r"rd|road|marg|street|st|lane|ln|avenue|ave|near|opp|opposite|behind|floor|shop|plot|building|complex|towers?|plaza|mall|market|baz+a+r|beside|next|above|below|main|highway|nh|gate|hospital|school|college|bank|temple|mandir|station|bus|stand|stop|chowk|circle|cir|cross|block|house|no|sector|phase|district|dist|tehsil|taluka?|post|po|village|vill|ward|room|flat|office|apartments?|society|arcade|cent(er|re)|hotel|state|india|unit|wing|park|square|junction|signal|flyover|bridge|metro|railway|petrol|pump|corporate|hub|sadak|path|sarani"


class AreaIndex:
    def __init__(self, raw_dir, country, boundaries, districts, region_names):
        self.raw, self.country, self.regions, self.districts, self.region_names = raw_dir, country, boundaries.regions, districts, region_names
        self.db = duckdb.connect()
        # How built-up a spot is, so "Bandra" finds Mumbai's before a village of that name
        self.busy = {(a, b): n for a, b, n in self.db.execute(f"select floor(bbox.ymin/{CELL})::int, floor(bbox.xmin/{CELL})::int, count(*) from '{raw_dir}/places.parquet' group by all").fetchall()}
        self.areas, self.seen = [], set()

    def _around(self, row, column): return sum(self.busy.get((row + i, column + j), 0) for i in (-1, 0, 1) for j in (-1, 0, 1))

    def _weight(self, lon, lat, size):
        """Lower comes first."""
        return round(20 - math.log2(1 + self._around(math.floor(lat / CELL), math.floor(lon / CELL)))) - {"city": 9, "town": 4}.get(size, 0)

    def _add(self, name, district, region, lon, lat, size, is_town=True):
        within = f"{district}, {self.region_names[region]}" if district and district != self.region_names[region] else self.region_names[region]
        self.areas.append(Area(name, within, round(lat, 3), round(lon, 3), self._weight(lon, lat, size), is_town))

    def add_mapped(self, skip=("village", "hamlet")):
        """Places the map knows by name."""
        skipped = ",".join(f"'{s}'" for s in skip)
        rows = self.db.execute(f"""select names.primary, class, subtype, region, bbox.xmin, bbox.ymin from '{self.raw}/divisions.parquet'
          where country = '{self.country.upper()}' and region is not null and names.primary is not null
          and subtype in ('locality','macrohood','neighborhood','microhood') and coalesce(class,'') not in ({skipped})""").fetchall()
        for (name, size, level, region, lon, lat), district in zip(rows, self.districts.name_at([r[4] for r in rows], [r[5] for r in rows])):
            if region not in self.region_names or (name, district) in self.seen or not district and self.country == "in": continue
            self.seen.add((name, district))
            self._add(name, district, region, lon, lat, size, is_town=size in ("city", "town") or level == "macrohood")

    def add_from_addresses(self):
        """Areas the map has no name for but businesses use in their addresses (Kothrud, Hadapsar, T. Nagar), where they sit close together."""
        rows = self.db.execute(f"""with a as (select trim(unnest(string_split(addresses[1].freeform, ','))) w, bbox.xmin x, bbox.ymin y from '{self.raw}/places.parquet' where addresses[1].freeform is not null and confidence > .3)
          select mode(w), median(x), median(y) from a where regexp_full_match(w, '[A-Z][A-Za-z .''-]{{3,28}}') and not regexp_matches(w, '(?i)\\b({STREET_WORDS})\\b')
          group by upper(w), floor(y * 2), floor(x * 2) having count(*) >= 40 and mad(x) < .012 and mad(y) < .012 order by count(*) desc""").fetchall()
        flat = lambda name: re.sub(r"\W", "", name.lower())
        have = {(flat(n), d) for n, d in self.seen}
        lons, lats = [r[1] for r in rows], [r[2] for r in rows]
        for (name, lon, lat), district, region in zip(rows, self.districts.name_at(lons, lats), self.regions.name_at(lons, lats)):
            if not district or not region or (flat(name), district) in have: continue
            have.add((flat(name), district))
            self._add(name.title() if name.isupper() and len(name) > 5 else name, district, region, lon, lat, "")

    def add_district_centres(self):
        """A district whose own name is not on the map as a town (Thrissur, Gwalior): use its busiest spot."""
        cells = sorted(k for k, n in self.busy.items() if n >= 8)       # so that a tie always ends the same way
        lons, lats, peaks = [(b + .5) * CELL for _, b in cells], [(a + .5) * CELL for a, _ in cells], {}
        for cell, lon, lat, district, region in zip(cells, lons, lats, self.districts.name_at(lons, lats), self.regions.name_at(lons, lats)):
            if district and region and self._around(*cell) > peaks.get((district, region), (0,))[0]: peaks[district, region] = (self._around(*cell), lon, lat)
        for (district, region), (_, lon, lat) in peaks.items():
            if (district, district) not in self.seen: self._add(district, district, region, lon, lat, "city")
