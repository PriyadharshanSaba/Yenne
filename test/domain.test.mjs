import test from "node:test";
import assert from "node:assert/strict";
import { CalendarDay, easterSunday, wallClock } from "../docs/src/domain/calendar.js";
import { Country } from "../docs/src/domain/country.js";
import { bearing, compassPoint, distance, shortestTurn } from "../docs/src/domain/geodesy.js";
import { declination, headingFrom } from "../docs/src/domain/heading.js";
import { Location } from "../docs/src/domain/location.js";
import { Basis, OpeningHours } from "../docs/src/domain/opening-hours.js";
import { Store, StoreType } from "../docs/src/domain/store.js";

const near = (a, b, e) => assert.ok(Math.abs(shortestTurn(a, b)) <= e, `${a} vs ${b}`);

test("distance and bearing", () => {
  // One degree of latitude is 111.195 km on the mean sphere
  assert.ok(Math.abs(distance(12, 77, 13, 77) - 111195) < 1);
  // Bengaluru to Mysuru is about 128 km to the south-west
  const d = distance(12.9716, 77.5946, 12.2958, 76.6394);
  assert.ok(d > 127000 && d < 130000, d);
  assert.equal(compassPoint(bearing(12.9716, 77.5946, 12.2958, 76.6394)), "south-west");
  near(bearing(12, 77, 13, 77), 0, .001);
  near(bearing(12, 77, 12, 77.01), 90, .01);
});
test("turn takes the short way round north", () => {
  assert.equal(shortestTurn(350, 10), 20);
  assert.equal(shortestTurn(10, 350), -20);
});
test("heading: flat, tilted, upright, rolled", () => {
  for (const h of [0, 45, 90, 200, 330]) {
    for (const b of [0, 20, 40, 60, 85, 90]) near(headingFrom(360 - h, b, 0), h, 1e-6);
    near(headingFrom(360 - h, 0, 25), h, 1e-6);
  }
});
test("declination matches the World Magnetic Model in every country", () => {
  for (const [lat, lon, d] of [[12.97, 77.59, -1.055], [28.61, 77.21, 1.341], [19.08, 72.88, .003], [26.14, 91.74, -.33], [34.15, 77.58, 2.457], [8.08, 77.55, -1.775], [27.59, 91.87, -.272],
    [52.52, 13.405, 5.279], [48.137, 11.575, 4.447], [50.94, 6.96, 3.454], [54.78, 9.44, 4.324],
    [-36.85, 174.76, 20.378], [-45.87, 170.5, 26.466], [-43.95, -176.56, 26.252]])
    assert.ok(Math.abs(declination({ lat, lon }) - d) < .15, `${lat},${lon}: ${declination({ lat, lon })}`);
});
test("calendar rules", () => {
  for (const [y, m, d] of [[2026, 4, 5], [2027, 3, 28], [2028, 4, 16]]) assert.equal(easterSunday(y).time, Date.UTC(y, m - 1, d));
  assert.ok(new CalendarDay(2027, 5, 27).matches("easter+60"));           // Corpus Christi
  assert.ok(new CalendarDay(2026, 11, 18).matches("penance") && new CalendarDay(2027, 11, 17).matches("penance") && !new CalendarDay(2027, 11, 24).matches("penance"));
  assert.ok(new CalendarDay(2027, 7, 1).matches("*-01") && !new CalendarDay(2027, 7, 2).matches("*-01"));
  assert.equal(new CalendarDay(2026, 12, 26).weekday, 5);
  const { day, minute } = wallClock(new Date("2026-12-26T19:00:00Z"), "Asia/Kolkata");
  assert.deepEqual([day.day, minute], [27, 30]);
});

const india = new Country({ code: "in", name: "India", timeZone: "Asia/Kolkata", regions: [
  { code: "KL", name: "Kerala", permittedHours: OpeningHours.parse("600-1260", Basis.PERMITTED), dryDays: { "*-01": "First of the month" } }] });
const germany = new Country({ code: "de", name: "Germany", timeZone: "Europe/Berlin", uses24HourClock: true, exemptTypes: [StoreType.PETROL_STATION], regions: [
  { code: "BE", name: "Berlin", holidays: ["12-25", "12-26"], earlyClosing: { "12-24": 840 } }] });
const store = (country, hours, type = StoreType.SUPERMARKET) => new Store({ id: "x", name: "X", type, city: "Y", location: new Location(0, 0), region: [...country.regions.values()][0],
  openingHours: hours && OpeningHours.parse(hours, Basis.LISTED) });
const MO_SA = "420-1320|420-1320|420-1320|420-1320|420-1320|420-1320||";

test("a store without hours of its own follows its state", () => {
  const s = store(india, null);
  assert.equal(s.country.name, "India");
  const day = s.statusAt(new Date("2026-12-26T12:00:00+05:30"));
  assert.ok(day.isOpen && !day.isConfirmed); assert.equal(day.minuteOfDay, 1260);
  const night = s.statusAt(new Date("2026-12-26T23:00:00+05:30"));
  assert.ok(night.isClosed); assert.deepEqual([night.minuteOfDay, night.daysAhead, night.changesIn], [600, 1, 660]);
});
test("dry days skip to the day after", () => {
  const status = store(india, null).statusAt(new Date("2026-12-31T22:00:00+05:30"));
  assert.ok(status.isClosed); assert.equal(status.daysAhead, 2); assert.equal(status.changesOn.day, 2);
  const dryDay = t => store(india, null).dryDayAt(new Date(t));
  assert.equal(dryDay("2026-09-30T19:00Z"), "First of the month");        // already 1 October in India
  assert.equal(dryDay("2026-09-30T18:00Z"), null);
});
test("Germany: Sundays, holidays and Christmas Eve", () => {
  const s = store(germany, MO_SA), at = t => s.statusAt(new Date(`${t}+01:00`));
  assert.ok(at("2026-12-23T21:59").isOpen); assert.ok(at("2026-12-23T22:00").isClosed);
  assert.equal(at("2026-12-24T10:00").minuteOfDay, 840);
  assert.ok(at("2026-12-24T14:30").isClosed);
  const holiday = at("2026-12-26T12:00");                                 // a Saturday, but a public holiday
  assert.ok(holiday.isClosed); assert.deepEqual([holiday.daysAhead, holiday.changesOn.weekday], [2, 0]);
  assert.ok(store(germany, "0-1440", StoreType.PETROL_STATION).statusAt(new Date("2026-12-24T20:00+01:00")).isRoundTheClock);
});
test("nights that run past midnight belong to the evening before", () => {
  const s = store(germany, "||||1080-1620|1080-1620||"), at = t => s.statusAt(new Date(`${t}+01:00`));
  assert.ok(at("2027-01-16T02:00").isOpen); assert.ok(at("2027-01-16T03:00").isClosed);
  assert.equal(at("2027-01-15T19:00").minuteOfDay, 180);
});
const newZealand = new Country({ code: "nz", name: "New Zealand", timeZone: "Pacific/Auckland", dryDays: { "easter-2": "Good Friday", "easter+0": "Easter Sunday", "12-25": "Christmas Day" }, lateOpening: { "04-25": 780 }, holidays: ["06-mon1", "2027-06-25"],
  regions: [{ code: "A", name: "Auckland", saleHours: [420, 1260] }, { code: "C", name: "Chatham Islands", timeZone: "Pacific/Chatham", saleHours: [420, 1380] }] });
test("New Zealand: the council's hours limit the store's, and some days have no sale", () => {
  const s = store(newZealand, "0-1440"), at = t => s.statusAt(new Date(t));
  assert.equal(at("2027-02-10T20:00+13:00").minuteOfDay, 1260);
  const night = at("2027-02-10T22:00+13:00");
  assert.ok(night.isClosed); assert.deepEqual([night.minuteOfDay, night.daysAhead], [420, 1]);
  assert.ok(at("2027-03-26T12:00+13:00").isClosed);                       // Good Friday
  assert.ok(at("2027-03-28T12:00+13:00").isClosed);                       // Easter Sunday
  assert.equal(at("2027-04-25T09:00+12:00").minuteOfDay, 780);            // Anzac Day
  assert.equal(new Store({ ...s, region: newZealand.region("C"), openingHours: s.openingHours }).statusAt(new Date("2027-02-10T20:00+13:00")).changesIn, 135);
  const region = newZealand.region("A");
  assert.equal(region.scheduleFor(new CalendarDay(2027, 6, 7)), 7); assert.equal(region.scheduleFor(new CalendarDay(2027, 6, 14)), 0); assert.equal(region.scheduleFor(new CalendarDay(2028, 6, 25)), 6);
});
test("summer time doesn't shift the hours", () => {
  assert.equal(store(germany, MO_SA).statusAt(new Date("2027-07-01T21:30:00+02:00")).changesIn, 30);
});
test("no hours at all is not the same as closed", () => {
  const status = store(germany, null).statusAt(new Date());
  assert.ok(!status.known && !status.isOpen && !status.isClosed);
});
