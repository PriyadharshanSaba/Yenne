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
test("declination matches the model at Bengaluru", () => assert.ok(Math.abs(g.declination(12.97, 77.59) + 1.057) < .05));
test("shop data is sane", () => {
  const { fields, rows } = JSON.parse(readFileSync(new URL("../docs/data/shops.json", import.meta.url)));
  assert.equal(fields.length, 9);
  assert.ok(rows.length > 200);
  for (const r of rows) {
    assert.ok(r[0] && r[4], `name and district: ${r}`);
    assert.ok(r[1] > 11.5 && r[1] < 18.5 && r[2] > 74 && r[2] < 78.7, `inside Karnataka: ${r}`);
    assert.doesNotMatch(r[0], /chit fund|addict|restaurant/i);
  }
});
test("css and js links carry current hashes (npm run stamp)", () => {
  for (const [n, s] of Object.entries(stamped())) assert.equal(readFileSync(new URL(`../docs/${n}`, import.meta.url), "utf8"), s, n);
});
