import { Country } from "../domain/country.js?v=5b41cb55";
import { isInside } from "../domain/geodesy.js?v=3ba3f3aa";
import { OpeningHours } from "../domain/opening-hours.js?v=b17bb9f9";

/** Countries, states and their rules, from data/countries.json, data/borders.json and data/dry.json. */
export class JsonRegionRepository {
  #countries = null;
  #borders = null;
  #dry = null;
  constructor(fetchJson) { this.fetchJson = fetchJson; }

  countries() {
    return this.#countries ??= once(this.fetchJson("countries.json").then(list => new Map(list.map(c => [c.code, toCountry(c)]))), () => { this.#countries = null; });
  }
  /** The country a place is in, or null where the app has no data. */
  async countryAt({ lat, lon }) {
    const [borders, countries] = await Promise.all([this.#borders ??= once(this.fetchJson("borders.json"), () => { this.#borders = null; }), this.countries()]);
    return countries.get(Object.keys(borders).find(code => isInside(borders[code], lat, lon))) ?? null;
  }
  async dryRegionAt({ lat, lon }) {
    const outlines = await (this.#dry ??= once(this.fetchJson("dry.json"), () => { this.#dry = null; }));
    return Object.keys(outlines).find(name => isInside(outlines[name], lat, lon)) ?? null;
  }
}
/** A failed download must not be remembered, so the next try can succeed. */
export const once = (promise, forget) => { promise.catch(forget); return promise; };

const toCountry = c => new Country({ ...c, regions: c.regions.map(r => ({
  ...r, permittedHours: r.permittedHours ? OpeningHours.parse(r.permittedHours, r.basis) : null, saleHours: r.saleHours?.split("-").map(Number) })) });
