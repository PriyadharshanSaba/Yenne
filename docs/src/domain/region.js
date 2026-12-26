import { HOLIDAY } from "./opening-hours.js?v=b17bb9f9";

const DAY_START = 0, NO_LIMIT = Infinity;

/** A state or council and its rules on selling alcohol. Rules of the whole country are included. */
export class Region {
  constructor({ code, name, country, timeZone, permittedHours = null, saleHours = null, dryDays = {}, holidays = [], earlyClosing = {}, lateOpening = {}, exemptTypes = [] }) {
    this.code = code;
    this.name = name;
    this.country = country;
    this.timeZone = timeZone;
    this.permittedHours = permittedHours;            // OpeningHours for stores that publish none
    this.saleHours = saleHours;                      // [from, to]: no alcohol outside, however long the store is open
    this.dryDays = dryDays;                          // {"10-02": "Gandhi Jayanti"}: no sale at all that day
    this.holidays = holidays;                        // stores keep their holiday hours
    this.earlyClosing = earlyClosing;                // {"12-24": 840}: shops shut early that day
    this.lateOpening = lateOpening;                  // {"04-25": 780}: no sale before that
    this.exemptTypes = exemptTypes;                  // store types that early closing doesn't bind
    Object.freeze(this);
  }
  /** The name of the dry day, or null on any other day. */
  dryDayOn(day) { return ruleFor(day, this.dryDays) ?? null; }
  /** Which entry of a store's opening hours applies on a day. */
  scheduleFor(day) { return this.holidays.some(rule => day.matches(rule)) ? HOLIDAY : day.weekday; }

  /** [from, to] in minutes: when a type of store may sell alcohol on a day. */
  sellingWindow(day, storeType) {
    const [from, to] = this.saleHours ?? [DAY_START, NO_LIMIT];
    const closes = this.exemptTypes.includes(storeType) ? NO_LIMIT : ruleFor(day, this.earlyClosing) ?? NO_LIMIT;
    return [Math.max(from, ruleFor(day, this.lateOpening) ?? DAY_START), Math.min(to, closes)];
  }
}
const ruleFor = (day, rules) => rules[Object.keys(rules).find(rule => day.matches(rule))];
