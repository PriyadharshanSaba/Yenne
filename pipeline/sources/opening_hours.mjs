// Turns OpenStreetMap opening_hours texts (JSON list on stdin) into one plain week each (JSON list on stdout).
// A week is eight days, Monday to Sunday and then public holidays: "600-1320|...|". Null: can't be put that way.
import { readFileSync } from "node:fs";
import OpeningHours from "opening_hours";

const MINUTE = 60000, DAY = 1440, LATE = 360;         // a night that ends by 06:00 belongs to the day before
// Three Mondays, in winter, spring and autumn, whose weeks hold no public holiday anywhere in India or Germany
const MONDAYS = [[2027, 1, 15], [2027, 5, 14], [2027, 8, 6]].map(d => new Date(...d));
const HOLIDAY = new Date(2027, 4, 6);                 // Ascension Day, a Thursday, a holiday all over Germany
const PLACE = { lat: 51, lon: 10, address: { country_code: "de", state: "Hessen" } };

const at = (day, offset) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset);

/** Opening spans of `count` days from `start`, cut at midnight unless they only run into the night. */
function daysFrom(hours, start, count) {
  const days = Array.from({ length: count }, () => []);
  for (const [from, to, isUnknown] of hours.getOpenIntervals(start, at(start, count))) {
    if (isUnknown) return null;
    let opens = (from - start) / MINUTE, closes = (to - start) / MINUTE;
    while (opens < closes) {
      const day = Math.floor(opens / DAY), midnight = (day + 1) * DAY;
      const end = closes <= midnight + LATE ? closes : midnight;
      days[day].push([opens - day * DAY, end - day * DAY]);
      opens = end;
    }
  }
  return days;
}
const write = days => days.map(day => day.map(span => span.join("-")).join(",")).join("|");

export function toWeek(text) {
  let hours;
  try { hours = new OpeningHours(text, PLACE); } catch { return null; }
  // A day extra on both sides, so that nights running into the next morning stay whole and with the right day
  const weeks = MONDAYS.map(monday => daysFrom(hours, at(monday, -1), 9)?.slice(1, 8));
  if (weeks.some(week => !week)) return null;
  const week = write(weeks[0]);
  if (weeks.some(w => write(w) !== week) || week === "||||||") return null;       // changes with the season, or never open
  // A store that says nothing about holidays keeps its Sunday hours: closed for most, open for petrol stations
  const holiday = /\bPH\b/.test(text) ? daysFrom(hours, at(HOLIDAY, -1), 3)?.[1] : weeks[0][6];
  return holiday ? `${week}|${write([holiday])}` : null;
}

if (process.argv[2] === "run") console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).map(toWeek)));
