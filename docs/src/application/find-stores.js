/** Metres. Beyond OPEN_REACH an open store is no help tonight, so the nearest one is shown instead. */
export const OPEN_REACH = 20000;
/** Widening searches: most people are answered by the first, a remote village by a later one. */
const RADII = [3000, 25000, 100000, 400000, 1500000, Infinity];
const NEARBY = 20;
/** Metres. A store farther than this says nothing about the law where the person is. */
const SAME_LAW = 100000;
/** A store known only by its locality is ranked as if it were this much farther, so an exact one nearby comes first. */
const APPROXIMATE_HANDICAP = 1500;
const QUIET_SAMPLE = 10, QUIET_SHARE = .6;

export const Outcome = Object.freeze({
  OPEN: "open",                 // the nearest open store
  QUIET: "quiet",               // the same, but most stores around are closed
  ALL_CLOSED: "all_closed",     // nothing open within reach: simply the nearest store
  CHOSEN: "chosen",             // the store the person picked
  DRY: "dry",                   // the law bans alcohol here
  DRY_DAY: "dry_day",           // the law bans it today
  ABROAD: "abroad",             // a country the app has no data for
  NONE: "none",
});

/** A store seen from where the person is, at one moment. */
export class NearbyStore {
  constructor(store, origin, instant) {
    this.store = store;
    this.distance = origin.distanceTo(store.location);
    this.bearing = origin.bearingTo(store.location);
    this.status = store.statusAt(instant);
  }
  get rank() { return this.distance + (this.store.isApproximate ? APPROXIMATE_HANDICAP : 0); }
}

/**
 * Finds the store to point at, and the ones around it.
 * Ports: storeRepository.within(location, radius), regionRepository.countries(), .countryAt(location) and
 * .dryRegionAt(location), hiddenStores.has(id).
 */
export class FindStores {
  constructor({ storeRepository, regionRepository, hiddenStores }) {
    this.storeRepository = storeRepository;
    this.regionRepository = regionRepository;
    this.hiddenStores = hiddenStores;
  }

  /** @param {{location, instant: Date, previousId?: string, chosenId?: string}} request */
  async execute({ location, instant, previousId = null, chosenId = null }) {
    if (!await this.regionRepository.countryAt(location)) {
      return { outcome: Outcome.ABROAD, covered: [...(await this.regionRepository.countries()).values()], target: null, nearby: [] };
    }
    const dryRegion = await this.regionRepository.dryRegionAt(location);
    if (dryRegion) return { outcome: Outcome.DRY, dryRegion, target: null, nearby: [] };

    const found = await this.#search(location, instant);
    if (!found.length) return { outcome: Outcome.NONE, target: null, nearby: [] };

    const nearby = found.slice(0, NEARBY);
    const chosen = chosenId && found.find(n => n.store.id === chosenId);
    if (chosen) return { outcome: Outcome.CHOSEN, target: chosen, nearby, dryDay: chosen.store.dryDayAt(instant) };

    const [nearest] = found, dryDay = nearest.distance <= SAME_LAW && nearest.store.dryDayAt(instant);
    if (dryDay) return { outcome: Outcome.DRY_DAY, dryDay, target: null, nearby };

    const open = found.filter(n => isUsefullyOpen(n));
    const target = steady(open.length ? open : found, previousId);
    const outcome = !open.length ? this.#outcomeWithoutOpen(target) : target !== found[0] && mostlyClosed(found) ? Outcome.QUIET : Outcome.OPEN;
    return { outcome, target, nearby };
  }

  async #search(location, instant) {
    let found = [];
    for (const radius of RADII) {
      const stores = await this.storeRepository.within(location, radius);
      found = stores.filter(s => !this.hiddenStores.has(s.id)).map(s => new NearbyStore(s, location, instant)).sort((a, b) => a.rank - b.rank);
      const isWide = radius > OPEN_REACH;
      if (isWide ? found.length : found.length >= NEARBY && found.some(isUsefullyOpen)) break;
    }
    return found;
  }

  #outcomeWithoutOpen(target) { return target.status.known ? Outcome.ALL_CLOSED : Outcome.OPEN; }
}

const isUsefullyOpen = n => n.status.isOpen && n.distance <= OPEN_REACH;
const mostlyClosed = found => {
  const sample = found.slice(0, QUIET_SAMPLE);
  return sample.filter(n => n.status.isClosed).length >= sample.length * QUIET_SHARE;
};
/** Between two equally near stores, GPS noise shouldn't make the needle jump. */
function steady(ranked, previousId) {
  const best = ranked[0], previous = ranked.find(n => n.store.id === previousId);
  return previous && previous.rank < best.rank + Math.min(40, best.distance * .1) ? previous : best;
}
