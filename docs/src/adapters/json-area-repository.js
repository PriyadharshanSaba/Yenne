import { Area, searchKey } from "../domain/area.js?v=05a438ef";

const FILES = ["in-towns", "de-towns", "nz-towns", "in-hoods", "de-hoods"];      // neighbourhoods are bigger files, so towns come first

/** Towns and neighbourhoods to choose from, from data/areas/. */
export class JsonAreaRepository {
  #areas = [];
  #otherNames = {};
  #loading = null;
  isComplete = false;
  constructor(fetchJson) { this.fetchJson = fetchJson; }

  loaded() { return this.#areas; }
  otherName(key) { return this.#otherNames[key]; }

  /** Loads everything once. onProgress runs as each file arrives. */
  load(onProgress) {
    return this.#loading ??= this.#loadAll(onProgress).catch(error => { this.#loading = null; this.#areas = []; throw error; });
  }
  async #loadAll(onProgress) {
    const names = await this.fetchJson("areas/other-names.json");        // {"bombay": "mumbai"}
    this.#otherNames = Object.fromEntries(Object.entries(names).map(([other, name]) => [searchKey(other), searchKey(name)]));
    for (const file of FILES) {
      const { where, rows } = await this.fetchJson(`areas/${file}.json`);
      this.#areas = this.#areas.concat(rows.map(([name, place, lat, lon, weight]) => new Area({ name, within: where[place], lat, lon, weight })));
      this.isComplete = file === FILES.at(-1);
      onProgress();
    }
  }
}
