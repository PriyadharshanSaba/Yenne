// Calendar days, and the dates that laws name: "10-02", "*-01" (monthly), "2027-06-25" (once), "06-mon1" (first Monday
// of June), "easter+1" and "penance".
const DAY = 86400000;

/** One calendar day, free of any time zone. */
export class CalendarDay {
  constructor(year, month, day) {
    this.time = Date.UTC(year, month - 1, day);
    const d = new Date(this.time);
    this.year = d.getUTCFullYear();
    this.month = d.getUTCMonth() + 1;
    this.day = d.getUTCDate();
    this.weekday = (d.getUTCDay() + 6) % 7;          // Monday is 0
    Object.freeze(this);
  }
  plus(days) { return new CalendarDay(this.year, this.month, this.day + days); }
  daysSince(other) { return Math.round((this.time - other.time) / DAY); }
  matches(rule) {
    const easter = /^easter([+-]\d+)$/.exec(rule);
    if (easter) return this.daysSince(easterSunday(this.year)) === Number(easter[1]);
    // Germany's day of penance: the Wednesday before 23 November
    if (rule === "penance") return this.month === 11 && this.weekday === 2 && this.day >= 16 && this.day <= 22;
    const monday = /^(\d+)-mon(\d)$/.exec(rule);
    if (monday) return Number(monday[1]) === this.month && this.weekday === 0 && Math.ceil(this.day / 7) === Number(monday[2]);
    const [day, month, year = this.year] = rule.split("-").reverse();
    return Number(year) === this.year && (month === "*" || Number(month) === this.month) && Number(day) === this.day;
  }
}

/** Gregorian Easter (Meeus, Jones and Butcher). */
export function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = b >> 2, e = b % 4,
    g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new CalendarDay(year, Math.floor(n / 31), n % 31 + 1);
}

const formatters = new Map();
/** The wall clock in a time zone: which day it is there, and how many minutes into it. */
export function wallClock(instant, timeZone) {
  if (!formatters.has(timeZone)) formatters.set(timeZone, new Intl.DateTimeFormat("en-GB",
    { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" }));
  const part = Object.fromEntries(formatters.get(timeZone).formatToParts(instant).map(p => [p.type, Number(p.value)]));
  return { day: new CalendarDay(part.year, part.month, part.day), minute: part.hour * 60 + part.minute };
}
