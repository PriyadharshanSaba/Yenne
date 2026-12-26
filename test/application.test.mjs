import test from "node:test";
import assert from "node:assert/strict";
import { describeStatus, formatDistance, formatTime, Presenter } from "../docs/src/adapters/presenter.js";
import { FindStores, Outcome } from "../docs/src/application/find-stores.js";
import { HiddenStores } from "../docs/src/application/hidden-stores.js";
import { SearchAreas } from "../docs/src/application/search-areas.js";
import { Area } from "../docs/src/domain/area.js";
import { Country } from "../docs/src/domain/country.js";
import { Location } from "../docs/src/domain/location.js";
import { Basis, OpeningHours } from "../docs/src/domain/opening-hours.js";
import { Certainty, Store, StoreType } from "../docs/src/domain/store.js";

const country = new Country({ code: "in", name: "India", timeZone: "UTC", searchPhrase: "wine shop", regions: [
  { code: "A", name: "Astate", permittedHours: OpeningHours.parse("600-1320", Basis.PERMITTED) }] });
const HERE = new Location(0, 0), NOON = new Date("2027-01-13T12:00Z"), NIGHT = new Date("2027-01-13T23:00Z");
const at = (id, metres, hours = null, extra = {}) => new Store({ id, name: id, type: StoreType.WINE_SHOP, city: "C", location: new Location(0, metres / 111195), region: country.region("A"),
  openingHours: hours && OpeningHours.parse(hours, Basis.LISTED), ...extra });
const memory = () => { const m = {}; return { get: (k, f) => m[k] ?? f, set: (k, v) => { m[k] = v; } }; };
function finder(stores, { dry = null, isCovered = true, hidden = new HiddenStores(memory()) } = {}) {
  const asked = [];
  const storeRepository = { within: async (place, radius) => { asked.push(radius); return stores.filter(s => place.distanceTo(s.location) <= radius); } };
  return { asked, hidden, find: r => new FindStores({ storeRepository, regionRepository: { countries: async () => new Map([["in", country]]), countryAt: async () => isCovered ? country : null, dryRegionAt: async () => dry }, hiddenStores: hidden }).execute({ location: HERE, instant: NOON, ...r }) };
}
const evening = [at("a", 100), at("b", 200), at("c", 300), at("late", 900, "600-1500")];

test("by day the nearest store wins", async () => {
  const r = await finder(evening).find();
  assert.deepEqual([r.outcome, r.target.store.id, r.nearby.length], [Outcome.OPEN, "a", 4]);
});
test("at night the nearest open store wins, and says the rest are closed", async () => {
  const r = await finder(evening).find({ instant: NIGHT });
  assert.deepEqual([r.outcome, r.target.store.id], [Outcome.QUIET, "late"]);
  assert.equal(r.nearby[0].store.id, "a");                                // the closed ones stay in the list
  const view = new Presenter().target(r, null);
  assert.match(view.note, /^Most other stores seem to be closed\. This is the nearest one open\. .*View all nearby stores/);
});
test("one closed neighbour isn't worth a message", async () => {
  const r = await finder([at("shut", 50, "0-60"), at("a", 100), at("b", 200), at("c", 300)]).find();
  assert.deepEqual([r.outcome, r.target.store.id], [Outcome.OPEN, "a"]);
});
test("nothing open within reach: the nearest store, said plainly", async () => {
  const r = await finder([at("a", 100), at("far", 50000, "0-1440")]).find({ instant: NIGHT });
  assert.deepEqual([r.outcome, r.target.store.id], [Outcome.ALL_CLOSED, "a"]);
  assert.match(new Presenter().target(r, null).note, /^All the stores nearby seem to be closed/);
});
test("a chosen store stays, open or not", async () => {
  const r = await finder(evening).find({ instant: NIGHT, chosenId: "b" });
  assert.deepEqual([r.outcome, r.target.store.id], [Outcome.CHOSEN, "b"]);
});
test("hidden stores are left out", async () => {
  const f = finder(evening); f.hidden.hide("a");
  assert.equal((await f.find()).target.store.id, "b");
  f.hidden.restore("a");
  assert.equal((await f.find()).target.store.id, "a");
});
test("a store known only by locality yields to an exact one a little farther", async () => {
  const r = await finder([at("vague", 500, null, { certainty: Certainty.APPROXIMATE }), at("sure", 1200)]).find();
  assert.equal(r.target.store.id, "sure");
});
test("GPS noise doesn't swap two equally near stores", async () => {
  const f = finder([at("a", 1000), at("b", 1030)]);
  assert.equal((await f.find({ previousId: "b" })).target.store.id, "b");
  assert.equal((await f.find()).target.store.id, "a");
});
test("searches only as wide as it must", async () => {
  const town = finder(Array.from({ length: 25 }, (_, i) => at(`s${i}`, 100 + i))); await town.find();
  assert.deepEqual(town.asked, [3000]);
  const desert = finder([at("only", 90000)]); assert.equal((await desert.find()).target.store.id, "only");
  assert.deepEqual(desert.asked, [3000, 25000, 100000]);
  assert.equal((await finder([]).find()).outcome, Outcome.NONE);
});
test("dry states point at nothing", async () => {
  const r = await finder(evening, { dry: "Bihar" }).find();
  assert.deepEqual([r.outcome, r.dryRegion, r.target], [Outcome.DRY, "Bihar", null]);
});

test("a country without data points at nothing, however near a store is, and says where the app works", async () => {
  const f = finder(evening, { isCovered: false }), r = await f.find();
  assert.deepEqual([r.outcome, r.target, r.nearby, f.asked], [Outcome.ABROAD, null, [], []]);
  assert.deepEqual(new Presenter().abroad(r.covered), { title: "Yenne isn't here yet", text: "It covers India." });
  assert.equal(new Presenter().abroad(["India", "Germany", "New Zealand"].map(name => ({ name }))).text, "It covers India, Germany and New Zealand.");
});
test("a dry day points at nothing, names the day and says when stores open again", async () => {
  const dry = new Country({ code: "in", name: "India", timeZone: "UTC", searchPhrase: "wine shop", dryDays: { "10-02": "Gandhi Jayanti" }, regions: [
    { code: "A", name: "Astate", permittedHours: OpeningHours.parse("600-1320", Basis.PERMITTED) }] }).region("A");
  const f = finder([at("a", 100, null, { region: dry })]), instant = new Date("2027-10-02T12:00Z");
  const r = await f.find({ instant });
  assert.deepEqual([r.outcome, r.target, r.nearby.length], [Outcome.DRY_DAY, null, 1]);
  assert.deepEqual(new Presenter().dryDay(r), { title: "Dry day: Gandhi Jayanti", lines: ["No alcohol sales today in Astate", "Stores likely open again tomorrow 10 AM"] });
  assert.match(new Presenter().target(await f.find({ instant, chosenId: "a" }), null).note, /^Dry day: Gandhi Jayanti/);
  assert.equal((await f.find({ instant: new Date("2027-10-03T12:00Z") })).outcome, Outcome.OPEN);
});

test("status in words", () => {
  const say = (s, t, is24 = false) => describeStatus(s.statusAt(t), { uses24HourClock: is24 });
  assert.equal(say(at("a", 0), NOON), "Likely open until 10 PM");
  assert.equal(say(at("a", 0), NIGHT), "Likely closed, opens tomorrow 10 AM");
  assert.equal(say(at("a", 0, "600-1320"), NOON, true), "Open until 22:00");
  assert.equal(say(at("a", 0, "0-1440"), NOON), "Open 24 hours");
  assert.equal(say(at("a", 0, "|||||600-1440||"), NOON), "Closed, opens Saturday 10 AM");
  assert.equal(formatTime(1350, false), "10:30 PM"); assert.equal(formatTime(0, true), "midnight"); assert.equal(formatTime(720, false), "12 PM");
});
test("distance labels", () => {
  assert.deepEqual(formatDistance(47.4), ["47", "m"]);
  assert.deepEqual(formatDistance(994), ["990", "m"]);
  assert.deepEqual(formatDistance(996), ["1.00", "km"]);
  assert.deepEqual(formatDistance(12345), ["12.3", "km"]);
});
test("area search forgives spelling", () => {
  const areas = [["München", 1], ["Köln", 1], ["Kölleda", 9], ["Bengaluru", 1], ["Gießen", 3], ["Whangārei Heads", 5], ["Whangārei", 9], ["Kol", 16]].map(([name, weight]) => new Area({ name, within: "", lat: 0, lon: 0, weight }));
  const search = new SearchAreas({ loaded: () => areas, otherName: k => ({ bangalore: "bengaluru" })[k] });
  const first = text => search.execute(text)[0]?.name;
  for (const [typed, name] of [["munchen", "München"], ["Muenchen", "München"], ["koel", "Köln"], ["Bangalore", "Bengaluru"], ["giessen", "Gießen"], ["Whangarei", "Whangārei"], ["kol", "Köln"], ["x", undefined]]) assert.equal(first(typed), name, typed);
});
