"""Which state, city or neighbourhood a point lies in, from Overture's division areas."""
import collections, math
import pyarrow.compute as pc, pyarrow.parquet as pq, shapely


class Layer:
    """Areas of one level."""
    def __init__(self, names, shapes):
        self.names, self.shapes, self.index = names, shapes, shapely.STRtree(shapes)

    def name_at(self, lons, lats, largest=False):
        """The smallest (or largest) area around each point, or "" outside all of them."""
        sign = -1 if largest else 1
        found, size, todo = [""] * len(lons), [math.inf] * len(lons), collections.defaultdict(list)
        for point, shape in zip(*self.index.query(shapely.points(lons, lats))): todo[shape].append(point)      # boxes first, then the exact shape
        for shape, points in todo.items():
            outline = self.shapes[shape]
            shapely.prepare(outline)
            for point, hit in zip(points, shapely.contains_xy(outline, [lons[p] for p in points], [lats[p] for p in points])):
                if hit and sign * outline.area < size[point]: found[point], size[point] = self.names[shape], sign * outline.area
        return found


REACH, DETAIL = .02, .005       # degrees, about 2 km and 500 m


class Boundaries:
    def __init__(self, raw_dir, country):
        table = pq.read_table(f"{raw_dir}/areas.parquet", columns=["geometry", "subtype", "class", "region", "country", "names"])
        rows = table.filter(pc.equal(table["country"], country.upper())).to_pylist()
        self.areas = [a for a in rows if a["region"] and a["class"] == "land"]
        self.region_names = {a["region"]: a["names"]["primary"] for a in self.areas if a["subtype"] == "region"}
        self.regions = self.layer({"region"}, lambda a: a["region"])

    def layer(self, subtypes, label=lambda a: a["names"]["primary"], keep=lambda a: True):
        chosen = [a for a in self.areas if a["subtype"] in subtypes and keep(a)]
        return Layer([label(a) for a in chosen], [shapely.from_wkb(a["geometry"]) for a in chosen])

    def country_outline(self):
        """The whole country as [lon, lat] rings, for telling people elsewhere that it isn't covered.
        Drawn about 2 km wide of the border, so nobody inside is ever turned away: not on a pier, nor by a rough GPS fix."""
        country = shapely.union_all([shapely.simplify(shape, DETAIL / 2).buffer(REACH, quad_segs=2) for shape in self.regions.shapes])
        country = shapely.simplify(country, DETAIL)
        return [[[round(x, 3), round(y, 3)] for x, y in ring.coords] for part in getattr(country, "geoms", [country]) for ring in (part.exterior, *part.interiors)]
