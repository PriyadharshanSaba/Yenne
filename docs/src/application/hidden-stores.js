/** Stores the person says aren't there. Port: storage.get(key, fallback) and storage.set(key, value). */
export class HiddenStores {
  static #KEY = "gone";
  constructor(storage) {
    this.storage = storage;
    this.ids = new Set(storage.get(HiddenStores.#KEY, []));
  }
  has(id) { return this.ids.has(id); }
  hide(id) { this.ids.add(id); this.#save(); }
  restore(id) { this.ids.delete(id); this.#save(); }
  #save() { this.storage.set(HiddenStores.#KEY, [...this.ids]); }
}
