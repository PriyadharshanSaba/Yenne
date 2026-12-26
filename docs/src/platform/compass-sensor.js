import { normalise } from "../domain/geodesy.js?v=3ba3f3aa";
import { declination, headingFrom } from "../domain/heading.js?v=d6470b32";

export const CompassState = Object.freeze({ IDLE: "idle", WAITING: "waiting", ON: "on", BLOCKED: "blocked", NONE: "none" });
const PATIENCE = 2500;                    // ms to wait for a first reading

/** The phone's compass, corrected to true north. */
export class CompassSensor {
  state = CompassState.IDLE;
  heading = null;                         // degrees from true north
  accuracy = null;                        // degrees either way, where the phone says
  #hasAbsolute = false;

  /** @param {() => {lat, lon}} whereabouts for the difference between magnetic and true north */
  constructor({ whereabouts, onHeading, onState }) {
    this.whereabouts = whereabouts;
    this.onHeading = onHeading;
    this.onState = onState;
  }
  get isLost() { return this.state === CompassState.BLOCKED || this.state === CompassState.NONE; }

  /** iPhone only allows this straight from a tap. */
  async start() {
    const Orientation = window.DeviceOrientationEvent;
    if (!Orientation) return this.#become(CompassState.NONE);
    if (this.state === CompassState.ON || this.state === CompassState.WAITING) return;
    try {
      // true asks for the magnetic sensor as well (Chrome). iPhone ignores it. Older browsers don't ask at all.
      if (Orientation.requestPermission && await Orientation.requestPermission(true) !== "granted") return this.#become(CompassState.BLOCKED);
    } catch { return this.#become(CompassState.BLOCKED); }
    this.#become(CompassState.WAITING);
    window.addEventListener("deviceorientationabsolute", this.#read);
    window.addEventListener("deviceorientation", this.#read);
    // Permission can be given and still no reading arrive: phones without the sensor, and some in-app browsers
    setTimeout(() => { if (this.heading === null) this.#become(CompassState.NONE); }, PATIENCE);
  }

  #become(state) { this.state = state; this.onState(); }

  #read = event => {
    const magnetic = this.#magneticHeading(event);
    if (magnetic === null) return;
    const isFirst = this.heading === null, before = this.accuracy;
    this.accuracy = event.webkitCompassAccuracy ?? null;
    this.heading = normalise(magnetic + (screen.orientation?.angle ?? window.orientation ?? 0) + declination(this.whereabouts()));
    if (isFirst) this.#become(CompassState.ON); else if (this.accuracy !== before) this.onState();
    this.onHeading();
  };
  #magneticHeading(event) {
    if (typeof event.webkitCompassHeading === "number") return event.webkitCompassAccuracy < 0 ? null : event.webkitCompassHeading;   // iPhone; below 0 it isn't calibrated yet
    const isAbsoluteEvent = event.type === "deviceorientationabsolute";
    if (!(event.absolute || isAbsoluteEvent) || event.alpha == null) return null;          // relative angles can't find north
    if (isAbsoluteEvent) this.#hasAbsolute = true; else if (this.#hasAbsolute) return null;
    return headingFrom(event.alpha, event.beta, event.gamma);
  }
}
