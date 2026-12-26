import { distance, shortestTurn } from "../domain/geodesy.js?v=3ba3f3aa";
import { Location } from "../domain/location.js?v=adacea1c";
import { OpeningHours } from "../domain/opening-hours.js?v=b17bb9f9";
import { Store } from "../domain/store.js?v=aa824b2b";
import { once } from "./json-region-repository.js?v=4c3183fd";

/**
 * Stores, cut into map tiles so a phone loads only what is near it.
 * data/stores/index.json lists the tiles, data/stores/<country>/<row>_<column>.json holds them.
 */
export class JsonStoreRepository {
  #tiles = null;
  constructor(fetchJson, regionRepository) {
    this.fetchJson = fetchJson;
    this.regionRepository = regionRepository;
  }

  /** Every store no farther than radius metres. */
  async within(location, radius) {
    const tiles = (await this.#index()).filter(tile => tile.distanceTo(location) <= radius);
    const stores = (await Promise.all(tiles.map(tile => this.#load(tile)))).flat();
    return stores.filter(store => location.distanceTo(store.location) <= radius);
  }

  #index() {
    return this.#tiles ??= once(this.fetchJson("stores/index.json").then(index =>
      Object.entries(index).flatMap(([country, { size, tiles }]) => tiles.map(name => new Tile(country, name, size)))), () => { this.#tiles = null; });
  }
  #load(tile) {
    return tile.stores ??= once(Promise.all([this.fetchJson(`stores/${tile.path}.json`), this.regionRepository.countries()])
      .then(([data, countries]) => toStores(data, countries.get(tile.country))), () => { tile.stores = null; });
  }
}

class Tile {
  constructor(country, name, size) {
    this.country = country;
    this.path = `${country}/${name}`;
    [this.south, this.west] = name.split("_").map(n => n * size);
    this.size = size;
    this.stores = null;
  }
  /** Metres to its closest edge, 0 inside. Never more than the true distance. */
  distanceTo({ lat, lon }) {
    const north = this.south + this.size, half = this.size / 2;
    const y = Math.min(north, Math.max(this.south, lat));
    // Counted from the tile's middle, so that it also works across the date line
    const fromMiddle = shortestTurn(this.west + half, lon), sideways = Math.max(0, Math.abs(fromMiddle) - half);
    if (y === lat && !sideways) return 0;
    // On an east or west edge the closest point is a little poleward, so allow for that
    return Math.min(...[y, this.south, north].map(edge => distance(lat, 0, edge, sideways))) * .99;
  }
}

/** Rows are arrays in the order of "fields". Opening hours repeat a lot, so rows point into one list. */
function toStores({ fields, hours, rows }, country) {
  const schedules = hours.map(([text, basis]) => OpeningHours.parse(text, basis)), seen = new Set();
  return rows.map(row => {
    const r = Object.fromEntries(fields.map((field, i) => [field, row[i]]));
    let id = `${r.lat},${r.lon}`;
    while (seen.has(id)) id += "," + r.name;         // several stores in one building
    seen.add(id);
    return new Store({ ...r, id, location: new Location(r.lat, r.lon), region: country.region(r.region), openingHours: r.hours === null ? null : schedules[r.hours] });
  });
}
