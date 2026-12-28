"""python3 -m unittest discover test"""
import collections, json, os, pathlib, sys, tempfile, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from pipeline.changes import compare, suspicious_losses
from pipeline.database import Database
from pipeline.germany.store_rules import type_of
from pipeline.germany.stores import with_station_shops_joined
from pipeline.india.candidates import Candidate
from pipeline.india.duplicates import merge
from pipeline.india.shop_rules import classify
from pipeline.mapped_stores import without_doubles
from pipeline.new_zealand import store_rules as nz
from pipeline.sources.opening_hours import parse_all
from pipeline.entities import Area, Basis, CountryData, OpeningHours, Store, StoreType
from pipeline.export import export, write_stores
from pipeline.refresh import SOURCES, with_collected_line
from pipeline.usual_hours import UsualHours

LISTED = lambda week: OpeningHours(week, Basis.LISTED)
def store(lat=50.0, hours=None, kind=StoreType.KIOSK, **more):
    return Store(**{"name": "X", "lat": lat, "lon": 8.0, "type": kind, "country": "de", "region": "DE-HE", "hours": hours, **more})


class OpeningHoursTexts(unittest.TestCase):
    CASES = {
        "24/7": "|".join(["0-1440"] * 8),
        "Mo-Sa 07:00-22:00": "|".join(["420-1320"] * 6) + "||",
        "Mo-Sa 07:00-22:00; PH off": "|".join(["420-1320"] * 6) + "||",
        "Mo-Su 06:00-22:00": "|".join(["360-1320"] * 8),                       # nothing said about holidays: as on Sundays
        "Mo-Su 06:00-22:00; PH off": "|".join(["360-1320"] * 7) + "|",
        "Fr,Sa 18:00-03:00": "||||1080-1620|1080-1620||",
        "Su 20:00-02:00": "||||||1200-1560|1200-1560",
        "Mo-Fr 09:00-13:00,14:00-18:00": "|".join(["540-780,840-1080"] * 5) + "|||",
    }
    def test_texts(self):
        unusable = ["by appointment", "Mo-Fr 08:00+", "Apr-Oct: Mo-Sa 08:00-20:00; Nov-Mar: Mo-Sa 08:00-18:00", "nonsense", ""]
        self.assertEqual({t: h.week for t, h in parse_all([*self.CASES, *unusable]).items()}, self.CASES)


class Germany(unittest.TestCase):
    def test_types(self):
        for tags, kind in (({"shop": "beverages"}, StoreType.DRINKS_MARKET), ({"amenity": "fuel"}, StoreType.PETROL_STATION), ({"amenity": "fuel", "automated": "yes"}, None),
                           ({"shop": "kiosk", "alcohol": "no"}, None), ({"shop": "convenience", "access": "private"}, None), ({"shop": "bakery"}, None)):
            self.assertIs(type_of(tags), kind, tags)
    def test_usual_hours(self):
        usual = UsualHours([store(hours=LISTED("480-1200|" * 7)) for _ in range(20)] + [store(hours=LISTED("600-1320|" * 7)) for _ in range(5)])
        self.assertEqual(usual.of(store()), OpeningHours("480-1200|" * 7, Basis.USUAL))
        self.assertIsNone(usual.of(store(kind=StoreType.WINE_SHOP)))
    def test_mapped_twice(self):
        kept = without_doubles([store(), store(50.0001, LISTED("0-1440")), store(50.01)], collections.Counter())
        self.assertEqual([s.hours is not None for s in kept], [True, False])


    def test_a_petrol_station_and_its_shop_are_one_store(self):
        station, shop = store(kind=StoreType.PETROL_STATION, brand="Aral", hours=LISTED("0-1440|" * 7)), store(50.0002, LISTED("360-1320|" * 7), brand="Aral")
        self.assertEqual(with_station_shops_joined([station, shop, store(50.0002)], collections.Counter())[0].hours, shop.hours)


class NewZealand(unittest.TestCase):
    def test_types(self):
        for tags, kind in (({"shop": "alcohol", "name": "Super Liquor"}, StoreType.LIQUOR_SHOP), ({"shop": "convenience", "name": "Four Square Kaiteriteri"}, StoreType.SUPERMARKET),
                           ({"shop": "convenience", "name": "Jumbo Dairy"}, None), ({"shop": "supermarket", "name": "Reduced to Clear"}, None), ({"shop": "alcohol", "name": "Hell Pizza"}, None),
                           ({"shop": "beverages", "name": "Chatime Tea"}, None)):
            self.assertIs(nz.type_of(tags), kind, tags)
    def test_trust_areas(self):
        self.assertTrue(nz.is_under_trust("Whau Local Board Area", "", 174.7))
        self.assertFalse(nz.is_under_trust("Upper Harbour Local Board Area", "", 174.7))


class India(unittest.TestCase):
    def test_rules(self):
        for name, is_shop in (("Jude Wine Shop", True), ("Hotel Nikhil Wine Shop", True), ("Balaji Chit Fund", False), ("Sula Vineyards", False), ("Royal Bar", False)):
            self.assertEqual(classify(name, "", "IN-KA"), is_shop, name)
        self.assertFalse(classify("Jude Wine Shop", "", "IN-GJ"))
    def test_merge_keeps_the_trusted_one_and_its_hours(self):
        weak = Candidate("Jude Wines", 12.9, 77.6, "IN-KA", "osm", 1.5, hours_text="Mo-Su 10:00-22:00")
        strong = Candidate("Jude Wine Shop", 12.9001, 77.6, "IN-KA", "official", 5)
        kept = merge([], [weak, strong], collections.Counter())
        self.assertEqual([(k.source, k.hours_text) for k in kept], [("official", "Mo-Su 10:00-22:00")])


class Refresh(unittest.TestCase):
    def kinds(self, old, new): return [(c.kind, c.detail) for c in compare(old, new)]
    def test_nothing_changed(self):
        twins = [store(), store(), store(50.0001)]
        self.assertEqual(self.kinds(twins, twins[::-1]), [])
    def test_changes(self):
        for new, kinds in ((store(50.002), [("moved", "222 m")]), (store(name="Y"), [("renamed", "was X")]), (store(hours=LISTED("0-1440")), [("hours", "none -> 0-1440")]),
                           (store(50.1), [("closed", ""), ("opened", "")]), (store(50.002, name="Y"), [("closed", ""), ("opened", "")])):
            self.assertEqual(self.kinds([store()], [new]), kinds)
    def test_a_moved_store_is_not_mistaken_for_its_neighbour(self):
        old, new = [store(), store(50.001)], [store(50.0011)]
        self.assertEqual([(c.kind, c.store.lat) for c in compare(old, new)], [("closed", 50.0)])
    def test_losses(self):
        self.assertEqual(suspicious_losses([store()] * 100, [store()] * 95), [])
        self.assertEqual(suspicious_losses([store()] * 100, [store()] * 94), [("DE-HE", 100, 94)])
        self.assertEqual(suspicious_losses([store()] * 5, [store()] * 2), [])
        self.assertEqual(suspicious_losses([store()] * 2, []), [("DE-HE", 2, 0)])
    def test_the_date_has_its_line(self):
        text = (pathlib.Path(__file__).parent.parent / SOURCES).read_text()
        self.assertIn("\nLast collected on X\n", with_collected_line(text, "Last collected on X"))


class Storage(unittest.TestCase):
    def test_database_gives_back_what_it_was_given(self):
        rules = {"code": "de", "name": "Germany", "timeZone": "Europe/Berlin", "regions": [{"code": "DE-HE", "name": "Hesse"}]}
        data = CountryData(rules, [store(50.1, LISTED("600-1320,1380-1500|" * 7)), store(50.2)], [Area("A", "B", 50, 8, 3, True)], {"Dry": [[[1, 2]]]}, [[[3, 4]]])
        with tempfile.TemporaryDirectory() as folder:
            database = Database(f"{folder}/x.sqlite"); database.save([data])
            loaded, = database.load()
        self.assertEqual((loaded.rules, loaded.stores, loaded.areas, loaded.dry_outlines, loaded.outline), (data.rules, data.stores, data.areas, data.dry_outlines, data.outline))

    def test_tiles(self):
        read = lambda path: json.loads(pathlib.Path(path).read_text())
        with tempfile.TemporaryDirectory() as out:
            write_stores(out, {"in": [], "de": [store(50.1, LISTED("|".join(["0-1440"] * 8))), store(50.7)]})
            self.assertEqual(read(f"{out}/stores/index.json")["de"], {"size": .5, "tiles": ["100_16", "101_16"]})
            self.assertEqual(read(f"{out}/stores/de/100_16.json")["hours"], [["0-1440", "listed"]])

    def test_the_apps_files_match_the_database(self):
        """docs/data is only ever written from the database. If this fails, run python3 -m pipeline.export"""
        root = pathlib.Path(__file__).parent.parent
        with tempfile.TemporaryDirectory() as out:
            export(Database().load(), out)
            fresh = {p.relative_to(out) for p in pathlib.Path(out).rglob("*.json")}
            shipped = {p.relative_to(root / "docs/data") for p in (root / "docs/data").rglob("*.json")} - {pathlib.Path("areas/other-names.json")}
            self.assertEqual(fresh, shipped)
            for path in fresh: self.assertEqual((pathlib.Path(out) / path).read_bytes(), (root / "docs/data" / path).read_bytes(), path)


if __name__ == "__main__": unittest.main()
