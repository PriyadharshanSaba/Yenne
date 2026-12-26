import { Outcome, OPEN_REACH } from "../application/find-stores.js?v=db635366";
import { compassPoint } from "../domain/geodesy.js?v=3ba3f3aa";
import { Basis } from "../domain/opening-hours.js?v=b17bb9f9";
import { Certainty, StoreType } from "../domain/store.js?v=aa824b2b";
import { directionsTo, searchFor, searchForStore } from "./map-links.js?v=d3ff6561";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DOUBT = { [Certainty.UNCONFIRMED]: "Unconfirmed", [Certainty.APPROXIMATE]: "Approximate" };
const TYPE = { [StoreType.SUPERMARKET]: "Supermarket", [StoreType.DRINKS_MARKET]: "Drinks store", [StoreType.WINE_SHOP]: "Wine shop", [StoreType.LIQUOR_SHOP]: "Liquor shop",
  [StoreType.CONVENIENCE]: "Convenience store", [StoreType.KIOSK]: "Kiosk", [StoreType.PETROL_STATION]: "Petrol station" };
const TRY_ANOTHER = "To try your luck, tap View all nearby stores.";
/** Metres. Past this the list may be missing a closer store. */
const THIN = 3000;

/** Turns what the use case found into the words and links on screen. */
export class Presenter {
  /** @param {string|null} areaName the area chosen by hand, or null for the person's own position */
  target({ outcome, target, dryDay }, areaName) {
    const { store, distance, status } = target, [number, unit] = formatDistance(distance);
    const isFar = distance > OPEN_REACH;
    const around = searchFor(areaName ? `${store.country.searchPhrase} near ${areaName}` : `${store.country.searchPhrase} near me`);
    return {
      number, unit,
      name: store.name,
      hours: describeStatus(status, store.country),
      detail: listOf(DOUBT[store.certainty], typeOf(store), store.address, store.area, store.city),
      note: this.#note(outcome, target, isFar, dryDay),
      link: isFar ? around : store.isApproximate ? searchForStore(store) : directionsTo(store.location),
      linkText: isFar ? "Search Google Maps" : store.isApproximate ? "Open in Google Maps" : "Directions",
      closerLink: distance > THIN && !isFar && outcome === Outcome.OPEN ? around : null,
      dialLabel: `${store.name} is ${number} ${unit} to the ${compassPoint(target.bearing)}`,
    };
  }

  #note(outcome, { status }, isFar, dryDay) {
    if (dryDay) return `Dry day: ${dryDay}. Selling alcohol is against the law today.`;
    if (isFar) return "There is probably a closer store that isn't on this list.";
    if (outcome === Outcome.QUIET) return `Most other stores seem to be closed. This is the nearest one ${status.isConfirmed ? "open" : "likely open"}. ${TRY_ANOTHER}`;
    if (outcome === Outcome.ALL_CLOSED) return `All the stores nearby seem to be closed. This is the nearest one, if you want to try your luck.`;
    return "";
  }

  /** @param {Country[]} covered the countries the app has data for */
  abroad(covered) { return { title: "Yenne isn't here yet", text: `It covers ${sentenceList(covered.map(c => c.name))}.` }; }

  dryState(regionName) { return { title: `${regionName} is a dry state`, lines: ["Selling alcohol is against the law here."] }; }

  dryDay({ dryDay, nearby: [{ store, status }] }) {
    const likely = status.isConfirmed ? "" : "likely ";
    return { title: `Dry day: ${dryDay}`, lines: [
      `No alcohol sales today in ${store.region.name}`,
      status.changesAt === null ? "" : `Stores ${likely}open again ${momentOf(status, store.country)}`] };
  }

  row({ store, distance, status }) {
    return {
      id: store.id, name: store.name, distance: formatDistance(distance).join(" "), isOpen: status.isOpen,
      detail: listOf(describeStatus(status, store.country), DOUBT[store.certainty]?.toLowerCase(), typeOf(store), store.area || (store.isApproximate && store.address) || store.city),
    };
  }

  /** Says where the times come from. */
  sources(nearby) {
    const guessed = nearby.map(n => n.store).filter(s => s.openingHours && !s.openingHours.isListed);
    const has = basis => guessed.find(s => s.openingHours.basis === basis);
    const permitted = has(Basis.PERMITTED), unverified = has(Basis.UNVERIFIED);
    const { region } = nearby[0].store, time = minute => formatTime(minute % 1440, region.country.uses24HourClock);
    return [
      region.saleHours && `${region.name} allows alcohol sales from ${time(region.saleHours[0])} to ${time(region.saleHours[1])}.`,
      permitted && `Likely times are the hours ${permitted.region.name} allows, not the store's own.`,
      has(Basis.USUAL) && "Likely times are when most stores of that kind are open.",
      unverified && `We found no published hours for ${unverified.region.name}, so times there are a guess.`,
    ].filter(Boolean).join(" ");
  }
}

const typeOf = store => store.country.typeMatters ? TYPE[store.type] : "";
const sentenceList = names => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const listOf = (...parts) => parts.filter((part, i) => part && parts.indexOf(part) === i).join(", ");

export function describeStatus(status, { uses24HourClock }) {
  if (!status.known) return "Hours unknown";
  const likely = status.isConfirmed ? "" : "Likely ", sentence = text => likely ? likely + text : text[0].toUpperCase() + text.slice(1);
  if (status.isRoundTheClock) return sentence("open 24 hours");
  if (status.changesAt === null) return sentence(status.isOpen ? "open" : "closed");
  return sentence(status.isOpen ? `open until ${formatTime(status.minuteOfDay, uses24HourClock)}` : `closed, opens ${momentOf(status, { uses24HourClock })}`);
}

/** When the status changes: "10 AM", "tomorrow 10 AM", "Monday 10 AM". */
function momentOf(status, { uses24HourClock }) {
  const day = status.daysAhead === 0 ? "" : status.daysAhead === 1 ? "tomorrow " : `${WEEKDAYS[status.changesOn.weekday]} `;
  return day + formatTime(status.minuteOfDay, uses24HourClock);
}

export function formatTime(minute, uses24HourClock) {
  if (minute === 0) return "midnight";
  const h = Math.floor(minute / 60), m = String(minute % 60).padStart(2, "0");
  if (uses24HourClock) return `${String(h).padStart(2, "0")}:${m}`;
  return `${h % 12 || 12}${m === "00" ? "" : ":" + m} ${h < 12 ? "AM" : "PM"}`;
}

/** Metres as [number, unit]. */
export function formatDistance(metres) {
  if (metres < 995) return [String(metres < 100 ? Math.round(metres) : Math.round(metres / 10) * 10), "m"];
  const km = metres / 1000;
  return [km < 10 ? km.toFixed(2) : km < 100 ? km.toFixed(1) : String(Math.round(km)), "km"];
}
