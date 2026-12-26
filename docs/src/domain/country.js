import { Region } from "./region.js?v=584ca687";

/** A country the app covers, with its states or councils. */
export class Country {
  constructor({ code, name, timeZone, uses24HourClock, typeMatters = false, searchPhrase, regions, dryDays = {}, holidays = [], earlyClosing = {}, lateOpening = {}, exemptTypes = [] }) {
    this.code = code;
    this.name = name;
    this.uses24HourClock = uses24HourClock;
    this.typeMatters = typeMatters;                  // many kinds of store sell alcohol, so the kind is worth a word
    this.searchPhrase = searchPhrase;                // what to look for on a map when we list nothing nearby
    this.regions = new Map(regions.map(r => [r.code, new Region({
      timeZone, exemptTypes, ...r, country: this,
      dryDays: { ...dryDays, ...r.dryDays }, holidays: [...holidays, ...(r.holidays ?? [])],
      earlyClosing: { ...earlyClosing, ...r.earlyClosing }, lateOpening: { ...lateOpening, ...r.lateOpening },
    })]));
    Object.freeze(this);
  }
  region(code) {
    const region = this.regions.get(code);
    if (!region) throw new Error(`${this.name} has no region ${code}`);
    return region;
  }
}
