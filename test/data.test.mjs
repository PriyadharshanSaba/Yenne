import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { JsonRegionRepository } from "../docs/src/adapters/json-region-repository.js";
import { JsonStoreRepository } from "../docs/src/adapters/json-store-repository.js";
import { CalendarDay } from "../docs/src/domain/calendar.js";
import { Location } from "../docs/src/domain/location.js";
import { Basis } from "../docs/src/domain/opening-hours.js";
import { Certainty, StoreType } from "../docs/src/domain/store.js";

// The app's own repositories, reading from disk instead of the network
const root = new URL("../docs/data/", import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root)));
const regions = new JsonRegionRepository(async path => read(path)), repository = new JsonStoreRepository(async path => read(path), regions);
const countries = await regions.countries(), dry = read("dry.json");
const all = await repository.within(new Location(30, 50), Infinity);
const india = all.filter(s => s.country.code === "in"), germany = all.filter(s => s.country.code === "de"), newZealand = all.filter(s => s.country.code === "nz");

test("every store is complete and inside its country", () => {
  const box = { in: [6.5, 37.2, 68, 97.5], de: [47.2, 55.1, 5.8, 15.1], nz: [-47.6, -34, -180, 180] };
  const types = new Set(Object.values(StoreType)), certainties = new Set(Object.values(Certainty));
  for (const s of all) {
    const [south, north, west, east] = box[s.country.code], { lat, lon } = s.location;
    assert.ok(lat > south && lat < north && lon > west && lon < east, `${s.name} ${s.id}`);
    assert.ok(s.name && s.city && s.region.name && types.has(s.type) && certainties.has(s.certainty), `${s.name} ${s.id}`);
  }
  assert.equal(new Set(all.map(s => s.id)).size, all.length);
});
test("India: as many shops as before, and none that is something else", () => {
  assert.ok(india.length > 7000, india.length);
  for (const a of JSON.parse(readFileSync(new URL("../data/added-shops.json", import.meta.url)))) assert.ok(india.some(s => s.name === a.name), `added shop kept: ${a.name}`);
  for (const s of india) assert.doesNotMatch(s.name, /chit fund|addict/i);
});
test("Germany: the whole country, all kinds of store", () => {
  assert.ok(germany.length > 60000, germany.length);
  for (const region of countries.get("de").regions.values()) assert.ok(germany.filter(s => s.region === region).length > 300, region.name);
  assert.ok(germany.filter(s => s.openingHours?.isListed).length > germany.length * .5);
});
test("New Zealand: every council, no dairies or petrol stations, no supermarkets where a trust holds the monopoly", () => {
  assert.ok(newZealand.length > 1700, newZealand.length);
  assert.ok(new Set(newZealand.map(s => s.region)).size > 60);
  assert.ok(newZealand.every(s => [StoreType.SUPERMARKET, StoreType.LIQUOR_SHOP, StoreType.WINE_SHOP].includes(s.type)));
  const near = (lat, lon) => newZealand.filter(s => new Location(lat, lon).distanceTo(s.location) < 2000);
  for (const [town, lat, lon] of [["Henderson", -36.88, 174.63], ["New Lynn", -36.908, 174.684], ["Invercargill", -46.41, 168.35], ["Gore", -46.1, 168.94]]) {
    assert.ok(near(lat, lon).some(s => s.type === StoreType.LIQUOR_SHOP), town); assert.ok(!near(lat, lon).some(s => s.type === StoreType.SUPERMARKET), town);
  }
  assert.ok(near(-36.85, 174.76).some(s => s.type === StoreType.SUPERMARKET));
});
test("every store in India has hours, and every store elsewhere nearly", () => {
  assert.ok(india.every(s => s.openingHours));
  for (const stores of [germany, newZealand]) assert.ok(stores.filter(s => !s.openingHours).length < stores.length * .01);
});
test("opening hours are possible times", () => {
  for (const hours of new Set(all.map(s => s.openingHours).filter(Boolean))) {
    assert.equal(hours.days.length, 8); assert.ok(Object.values(Basis).includes(hours.basis));
    for (const day of hours.days) day.reduce((end, [opens, closes]) => { assert.ok(opens >= end && opens < closes && opens < 1440 && closes <= 1800, `${day}`); return closes; }, 0);
  }
});
test("stores near every main city", () => {
  for (const [name, lat, lon] of [["Bengaluru", 12.97, 77.59], ["Chennai", 13.08, 80.27], ["Mumbai", 19.07, 72.87], ["Pune", 18.52, 73.86], ["Delhi", 28.61, 77.21], ["Gurugram", 28.46, 77.03], ["Kolkata", 22.57, 88.36], ["Hyderabad", 17.39, 78.49], ["Kochi", 9.98, 76.28], ["Lucknow", 26.85, 80.95], ["Jaipur", 26.91, 75.79], ["Bhopal", 23.26, 77.41], ["Raipur", 21.25, 81.63], ["Bhubaneswar", 20.3, 85.82], ["Guwahati", 26.14, 91.74], ["Panaji", 15.49, 73.83], ["Chandigarh", 30.73, 76.78], ["Puducherry", 11.93, 79.83],
    ["Berlin", 52.52, 13.4], ["Hamburg", 53.55, 10], ["München", 48.14, 11.58], ["Köln", 50.94, 6.96], ["Frankfurt", 50.11, 8.68], ["Stuttgart", 48.78, 9.18], ["Leipzig", 51.34, 12.37], ["Dresden", 51.05, 13.74], ["Bremen", 53.08, 8.8], ["Hannover", 52.37, 9.73], ["Rostock", 54.09, 12.13], ["Saarbrücken", 49.23, 7], ["Erfurt", 50.98, 11.03], ["Magdeburg", 52.13, 11.63], ["Kiel", 54.32, 10.13], ["Potsdam", 52.4, 13.06], ["Mainz", 50, 8.27],
    ["Auckland", -36.85, 174.76], ["Wellington", -41.29, 174.78], ["Christchurch", -43.53, 172.64], ["Hamilton", -37.79, 175.28], ["Tauranga", -37.69, 176.17], ["Dunedin", -45.87, 170.5], ["Queenstown", -45.03, 168.66], ["Nelson", -41.27, 173.28], ["Whangārei", -35.73, 174.32], ["Invercargill", -46.41, 168.35]]) {
    const here = new Location(lat, lon);
    assert.ok(all.some(s => here.distanceTo(s.location) < 6000), name);
  }
});
test("loading by tiles finds the same stores as looking at all of them", async () => {
  const fresh = new JsonStoreRepository(async path => read(path), regions);
  for (const [lat, lon] of [[12.999, 77.001], [52.5, 13.5], [47.6, 7.6], [22.57, 88.36], [-36.999, 174.99]]) for (const radius of [3000, 25000]) {
    const here = new Location(lat, lon), ids = list => list.map(s => s.id).sort().join();
    assert.equal(ids(await fresh.within(here, radius)), ids(all.filter(s => here.distanceTo(s.location) <= radius)), `${here} ${radius}`);
  }
});
test("dry days: 2 October in all of India, 1 October only in Kerala", () => {
  const regions = [...countries.get("in").regions.values()], dry = (month, day) => regions.filter(r => r.dryDayOn(new CalendarDay(2027, month, day)));
  for (const [month, day] of [[1, 26], [8, 15], [10, 2]]) assert.equal(dry(month, day).length, regions.length);
  assert.deepEqual(dry(10, 1).map(r => r.name), ["Kerala"]);
  assert.equal(dry(10, 3).length, 0);
});
test("dry states: outlines are right and no shop is listed inside", async () => {
  const where = (lat, lon) => regions.dryRegionAt({ lat, lon });
  for (const [state, lat, lon] of [["Gujarat", 23.02, 72.57], ["Gujarat", 21.17, 72.83], ["Bihar", 25.6, 85.14], ["Nagaland", 25.67, 94.11], ["Mizoram", 23.73, 92.72]]) assert.equal(await where(lat, lon), state);
  for (const [lat, lon] of [[20.41, 72.83], [20.71, 70.98], [20.27, 73.01], [19.07, 72.87], [25.32, 83], [26.14, 91.74], [12.97, 77.59], [52.5, 13.4]]) assert.equal(await where(lat, lon), null, `${lat},${lon}`);
  for (const s of india) assert.equal(await where(s.location.lat, s.location.lon), null, s.name);
  assert.equal(Object.keys(dry).length, 4);
});
test("borders: neighbours are abroad, and every store and area is inside its own country", async () => {
  const where = async (lat, lon) => (await regions.countryAt({ lat, lon }))?.code ?? null;
  const home = { in: [[28.61, 77.21], [8.08, 77.55], [34.16, 77.58], [11.67, 92.74], [10.57, 72.64], [23.83, 91.28]], de: [[52.52, 13.4], [54.18, 7.89], [47.7, 8.69], [47.593, 7.62]], nz: [[-36.85, 174.76], [-46.9, 168.13], [-43.95, -176.56]] };
  for (const [code, places] of Object.entries(home)) for (const [lat, lon] of places) assert.equal(await where(lat, lon), code, `${lat},${lon}`);
  const abroad = { Singapore: [1.3, 103.83], Kathmandu: [27.72, 85.32], Lahore: [31.55, 74.34], Dhaka: [23.81, 90.41], Colombo: [6.93, 79.86], Thimphu: [27.47, 89.64], Vienna: [48.21, 16.37], Strasbourg: [48.573, 7.752],
    Basel: [47.55, 7.59], Zurich: [47.37, 8.54], Innsbruck: [47.27, 11.4], Copenhagen: [55.68, 12.57], Sydney: [-33.87, 151.21], London: [51.5, -.12], "New York": [40.71, -74] };
  for (const [name, [lat, lon]] of Object.entries(abroad)) assert.equal(await where(lat, lon), null, name);
  const atSea = new Set(["Insel Lütje Hörn", "Küstengewässer einschließlich Anteil am Festlandsockel"]);        // a sandbank nobody lives on, and open water
  for (const { name, country, location } of all) assert.equal(await where(location.lat, location.lon), country.code, name);
  for (const file of ["in-towns", "in-hoods", "de-towns", "de-hoods", "nz-towns"]) {
    for (const [name, , lat, lon] of read(`areas/${file}.json`).rows) if (!atSea.has(name)) assert.equal(await where(lat, lon), file.slice(0, 2), `${file} ${name}`);
  }
});
test("area search data lines up", () => {
  for (const file of ["in-towns", "in-hoods", "de-towns", "de-hoods", "nz-towns"]) {
    const { where, rows } = read(`areas/${file}.json`);
    assert.ok(rows.length > (file.startsWith("nz") ? 500 : 5000), file);
    for (const [name, place, lat, lon] of rows) assert.ok(name && where[place] && Math.abs(lat) > 6 && Math.abs(lon) > 5, `${file} ${name}`);
  }
  for (const old of ["shops.json", "places.json", "hoods.json"]) assert.ok(!existsSync(new URL(old, root)), old);
});
test("across the date line only New Zealand is loaded", async () => {
  const loaded = [], fresh = new JsonStoreRepository(async path => { loaded.push(path); return read(path); }, regions);
  const stores = await fresh.within(new Location(-43.95, -176.56), 1500000);
  assert.ok(stores.length > 1000 && loaded.every(path => path === "stores/index.json" || path.startsWith("stores/nz/")));
});
