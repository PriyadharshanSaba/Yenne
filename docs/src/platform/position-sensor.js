import { Location } from "../domain/location.js?v=adacea1c";

export const PositionProblem = Object.freeze({ BLOCKED: "blocked", NO_FIX: "no_fix" });
const DENIED = 1;

/** The phone's position, followed until stop(). */
export class PositionSensor {
  #watch = null;
  #hasFix = false;
  constructor({ onFix, onProblem }) { this.onFix = onFix; this.onProblem = onProblem; }

  start(isPrecise = true) {
    if (!navigator.geolocation) return this.onProblem(PositionProblem.BLOCKED);
    this.stop();
    this.#watch = navigator.geolocation.watchPosition(({ coords }) => {
      this.#hasFix = true;
      this.onFix({ location: new Location(coords.latitude, coords.longitude), accuracy: coords.accuracy });
    }, error => {
      if (error.code !== DENIED && this.#hasFix) return;                    // a dropped fix: keep the last one
      if (error.code !== DENIED && isPrecise) return this.start(false);     // no satellites indoors: settle for wifi and cell towers
      this.stop();
      this.onProblem(error.code === DENIED ? PositionProblem.BLOCKED : PositionProblem.NO_FIX);
    }, { enableHighAccuracy: isPrecise, maximumAge: isPrecise ? 2000 : 60000, timeout: isPrecise ? 12000 : 10000 });
  }
  stop() {
    if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
    this.#watch = null;
    this.#hasFix = false;
  }
  /** Runs when location is switched on in settings while the page is open. */
  onAllowed(callback) {
    try {
      navigator.permissions.query({ name: "geolocation" }).then(p => { p.onchange = () => { if (p.state === "granted") callback(); }; }, () => {});
    } catch { /* older browsers */ }
  }
}
