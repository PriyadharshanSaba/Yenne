export const HOLIDAY = 7;                            // the day after Monday (0) to Sunday (6)

/** How the hours are known, most trustworthy first. */
export const Basis = Object.freeze({
  LISTED: "listed",             // published for this very store
  USUAL: "usual",               // when most stores like it are open
  PERMITTED: "permitted",       // the hours the state allows
  UNVERIFIED: "unverified",     // no published rule found for the state, so a cautious window
});

/** A week of opening times plus one for public holidays. Times are minutes from midnight; past 1440 is after midnight. */
export class OpeningHours {
  /** @param {number[][][]} days eight lists of [opens, closes], Monday to Sunday and then public holidays */
  constructor(days, basis) {
    this.days = days;
    this.basis = basis;
    Object.freeze(this);
  }

  /** Reads "600-1350|...": eight days split by "|", times by ",". One day alone stands for all eight. */
  static parse(text, basis) {
    const days = text.split("|").map(day => day ? day.split(",").map(span => span.split("-").map(Number)) : []);
    return new OpeningHours(days.length === 1 ? Array(8).fill(days[0]) : days, basis);
  }

  on(dayIndex) { return this.days[dayIndex]; }
  get isListed() { return this.basis === Basis.LISTED; }
}
