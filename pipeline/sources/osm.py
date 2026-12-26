"""OpenStreetMap features, from the GeoJSON lines that extract_osm.sh writes."""
import json
from dataclasses import dataclass
import shapely

GONE = ("disused", "abandoned", "demolished", "removed", "was:", "razed")


@dataclass(frozen=True)
class Feature:
    lat: float
    lon: float
    tags: dict

    @property
    def is_gone(self): return any(k.startswith(GONE) for k in self.tags)


def read_features(path):
    with open(path) as lines:
        for line in lines:
            item = json.loads(line.strip("\x1e\n"))
            geometry = item["geometry"]
            if geometry["type"] == "Point": lon, lat = geometry["coordinates"]
            else:
                west, south, east, north = shapely.from_geojson(json.dumps(geometry)).bounds
                lon, lat = (west + east) / 2, (south + north) / 2
            yield Feature(lat, lon, item["properties"])
