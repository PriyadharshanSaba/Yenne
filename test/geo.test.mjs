import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stamped } from "../scripts/stamp.mjs";
import * as g from "../docs/geo.js";
const near = (a, b, e) => assert.ok(Math.abs(g.turn(a, b)) <= e, `${a} vs ${b}`);

test("distance and bearing", () => {
  // One degree of latitude is 111.195 km on the mean sphere
  assert.ok(Math.abs(g.distance(12, 77, 13, 77) - 111195) < 1);
  // Bengaluru to Mysuru is about 128 km to the south-west
  const d = g.distance(12.9716, 77.5946, 12.2958, 76.6394);
  assert.ok(d > 127000 && d < 130000, d);
  assert.equal(g.compassPoint(g.bearing(12.9716, 77.5946, 12.2958, 76.6394)), "south-west");
  near(g.bearing(12, 77, 13, 77), 0, .001);
  near(g.bearing(12, 77, 12, 77.01), 90, .01);
});
test("turn takes the short way round north", () => {
  assert.equal(g.turn(350, 10), 20);
  assert.equal(g.turn(10, 350), -20);
});
test("heading: flat, tilted, upright, rolled", () => {
  for (const h of [0, 45, 90, 200, 330]) {
    for (const b of [0, 20, 40, 60, 85, 90]) near(g.headingFrom(360 - h, b, 0), h, 1e-6);
    near(g.headingFrom(360 - h, 0, 25), h, 1e-6);
  }
});
test("distance labels", () => {
  assert.deepEqual(g.formatDistance(47.4), ["47", "m"]);
  assert.deepEqual(g.formatDistance(994), ["990", "m"]);
  assert.deepEqual(g.formatDistance(996), ["1.00", "km"]);
  assert.deepEqual(g.formatDistance(12345), ["12.3", "km"]);
});
test("declination matches the World Magnetic Model across India", () => {
  for (const [la, lo, d] of [[12.97, 77.59, -1.055], [28.61, 77.21, 1.341], [19.08, 72.88, .003], [26.14, 91.74, -.33], [34.15, 77.58, 2.457], [8.08, 77.55, -1.775], [27.59, 91.87, -.272]])
    assert.ok(Math.abs(g.declination(la, lo) - d) < .15, `${la},${lo}: ${g.declination(la, lo)}`);
});
const data = f => JSON.parse(readFileSync(new URL(`../docs/data/${f}.json`, import.meta.url)));
const { fields, rows } = data("shops"), dry = data("dry");
test("shop data is sane", () => {
  assert.deepEqual(fields, ["name", "lat", "lon", "area", "district", "address", "kind", "source"]);
  assert.ok(rows.length > 7000, rows.length);
  for (const a of JSON.parse(readFileSync(new URL("../data/added-shops.json", import.meta.url)))) assert.ok(rows.some(r => r[0] === a.name), `added shop kept: ${a.name}`);
  for (const r of rows) {
    assert.ok(r[0] && r[4], `name and district: ${r}`);
    assert.ok(r[1] > 6.5 && r[1] < 37.2 && r[2] > 68 && r[2] < 97.5, `inside India: ${r}`);
    assert.ok(["shop", "msil", "unconfirmed", "approx"].includes(r[6]), `${r}`);
    if (r[7] !== "added" && r[7] !== "official") assert.doesNotMatch(r[0], /chit fund|addict|toddy|^(?!.*(shop|store|off counter)).*restaurant/i);
  }
});
test("every place with legal sale has shops near its main cities", () => {
  for (const [n, la, lo] of [["Bengaluru", 12.97, 77.59], ["Chennai", 13.08, 80.27], ["Mumbai", 19.07, 72.87], ["Pune", 18.52, 73.86], ["Delhi", 28.61, 77.21], ["Gurugram", 28.46, 77.03], ["Kolkata", 22.57, 88.36], ["Hyderabad", 17.39, 78.49], ["Kochi", 9.98, 76.28], ["Lucknow", 26.85, 80.95], ["Jaipur", 26.91, 75.79], ["Bhopal", 23.26, 77.41], ["Raipur", 21.25, 81.63], ["Bhubaneswar", 20.3, 85.82], ["Guwahati", 26.14, 91.74], ["Panaji", 15.49, 73.83], ["Chandigarh", 30.73, 76.78], ["Puducherry", 11.93, 79.83]])
    assert.ok(rows.some(r => g.distance(la, lo, r[1], r[2]) < 6000), n);
});
test("dry states: outlines are right and no shop is listed inside", () => {
  const where = (la, lo) => Object.keys(dry).find(k => g.inside(dry[k], la, lo));
  for (const [s, la, lo] of [["Gujarat", 23.02, 72.57], ["Gujarat", 21.17, 72.83], ["Bihar", 25.6, 85.14], ["Nagaland", 25.67, 94.11], ["Mizoram", 23.73, 92.72]]) assert.equal(where(la, lo), s);
  for (const [la, lo] of [[20.41, 72.83], [20.71, 70.98], [20.27, 73.01], [19.07, 72.87], [25.32, 83], [26.14, 91.74], [12.97, 77.59]]) assert.equal(where(la, lo), undefined, `${la},${lo}`);
  for (const r of rows) assert.equal(where(r[1], r[2]), undefined, `${r}`);
});
test("area search data lines up", () => {
  const p = data("places");
  for (const r of [...p.rows, ...data("hoods")]) assert.ok(r[0] && p.where[r[1]] && r[2] > 6 && r[3] > 68, `${r}`);
});
test("css and js links carry current hashes (npm run stamp)", () => {
  for (const [n, s] of Object.entries(stamped())) assert.equal(readFileSync(new URL(`../docs/${n}`, import.meta.url), "utf8"), s, n);
});
