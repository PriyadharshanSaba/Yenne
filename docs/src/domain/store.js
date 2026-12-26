import { wallClock } from "./calendar.js?v=c954af00";

export const StoreType = Object.freeze({
  WINE_SHOP: "wine_shop",                 // India: any licensed take-away shop. Elsewhere: a wine merchant
  MRP_OUTLET: "mrp_outlet",               // Karnataka's government shops, sold at the printed price
  GOVERNMENT: "government",               // other state-run shops
  LIQUOR_SHOP: "liquor_shop",
  DRINKS_MARKET: "drinks_market",
  SUPERMARKET: "supermarket",
  CONVENIENCE: "convenience",
  KIOSK: "kiosk",
  PETROL_STATION: "petrol_station",
});

/** How sure we are that the store stands where we say. */
export const Certainty = Object.freeze({
  EXACT: "exact",
  UNCONFIRMED: "unconfirmed",             // weak evidence, or a neighbour's position
  APPROXIMATE: "approximate",             // known only by locality
});

const DAY = 1440, WEEK_AHEAD = 7;

/** A place that sells alcohol to take away. */
export class Store {
  constructor({ id, name, type, location, area = "", city, region, address = "", certainty = Certainty.EXACT, openingHours = null }) {
    this.id = id;
    this.name = name;
    this.type = type;
    this.location = location;
    this.area = area;
    this.city = city;
    this.region = region;
    this.address = address;
    this.certainty = certainty;
    this.openingHours = openingHours ?? region.permittedHours;
    Object.freeze(this);
  }

  get country() { return this.region.country; }
  get isApproximate() { return this.certainty === Certainty.APPROXIMATE; }

  /** When it is open and may sell alcohol on one calendar day, after dry days, holidays and local limits. */
  hoursOn(day) {
    if (!this.openingHours || this.region.dryDayOn(day)) return [];
    const hours = this.openingHours.on(this.region.scheduleFor(day));
    const [from, to] = this.region.sellingWindow(day, this.type);
    return hours.map(([opens, closes]) => [Math.max(opens, from), Math.min(closes, to)]).filter(([opens, closes]) => opens < closes);
  }

  /** The name of the dry day its region has at this moment, or null. */
  dryDayAt(instant) { return this.region.dryDayOn(wallClock(instant, this.region.timeZone).day); }

  /** Is the store open at this moment, and when does that change? */
  statusAt(instant) {
    if (!this.openingHours) return new StoreStatus({ known: false });
    const now = wallClock(instant, this.region.timeZone);
    const isConfirmed = this.openingHours.isListed;
    for (const [opens, closes] of this.#spansFrom(now.day)) {
      if (closes <= now.minute) continue;
      return opens <= now.minute
        ? new StoreStatus({ isOpen: true, isConfirmed, changesIn: closes - now.minute, changesAt: closes, today: now.day })
        : new StoreStatus({ isOpen: false, isConfirmed, changesIn: opens - now.minute, changesAt: opens, today: now.day });
    }
    return new StoreStatus({ isOpen: false, isConfirmed });
  }

  /** Opening spans from yesterday to a week ahead, in minutes from today's midnight, joined where one runs into the next. */
  #spansFrom(today) {
    const spans = [];
    for (let i = -1; i <= WEEK_AHEAD; i++)
      for (const [opens, closes] of this.hoursOn(today.plus(i))) {
        const span = [opens + i * DAY, closes + i * DAY], last = spans.at(-1);
        if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
        else spans.push(span);
      }
    return spans;
  }
}

/** Whether a store is open, and when that changes. */
export class StoreStatus {
  constructor({ known = true, isOpen = false, isConfirmed = false, changesIn = null, changesAt = null, today = null }) {
    this.known = known;
    this.isOpen = isOpen;
    this.isConfirmed = isConfirmed;       // the store published these hours itself
    this.changesIn = changesIn;           // minutes from now, or null when no change is in sight
    this.changesAt = changesAt;           // minutes from today's midnight at the store
    this.today = today;                   // the calendar day at the store
    Object.freeze(this);
  }
  get isClosed() { return this.known && !this.isOpen; }
  get isRoundTheClock() { return this.isOpen && this.changesIn > 2 * DAY; }
  get minuteOfDay() { return this.changesAt === null ? null : ((this.changesAt % DAY) + DAY) % DAY; }
  /** 0 when the change comes today, 1 tomorrow and so on. */
  get daysAhead() { return this.changesAt === null ? null : Math.floor(this.changesAt / DAY); }
  /** The calendar day of the change. */
  get changesOn() { return this.today?.plus(this.daysAhead) ?? null; }
}
