import { Location } from "./location.js?v=adacea1c";

/** A town or neighbourhood a person can choose instead of using GPS. */
export class Area {
  /** @param {number} weight lower for bigger, busier places */
  constructor({ name, within, lat, lon, weight }) {
    this.name = name;
    this.within = within;
    this.location = new Location(lat, lon);
    this.weight = weight;
    this.key = searchKey(name);
  }
}

/** Spelling without case, spaces or accents, so "Koln", "Köln" and "Koeln" are one. */
export const searchKey = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC")
  .replace(/ß/g, "ss").replace(/([aou])e/g, "$1").replace(/[^\p{L}\p{N}]/gu, "");
