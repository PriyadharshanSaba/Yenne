import { bearing, distance } from "./geodesy.js?v=3ba3f3aa";

/** A point on the map. */
export class Location {
  constructor(lat, lon) {
    this.lat = lat;
    this.lon = lon;
    Object.freeze(this);
  }
  distanceTo(other) { return distance(this.lat, this.lon, other.lat, other.lon); }
  bearingTo(other) { return bearing(this.lat, this.lon, other.lat, other.lon); }
}
