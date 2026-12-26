import { Outcome } from "../application/find-stores.js?v=db635366";
import { CompassSensor } from "./compass-sensor.js?v=bd81755e";
import { stayAwake } from "./device.js?v=5c6946b9";
import { $, show } from "./dom.js?v=22148274";
import { PositionProblem, PositionSensor } from "./position-sensor.js?v=dd857677";

const REFRESH = 30000;                    // ms: stores open and close while the page is up

/** Connects taps and sensors to the use cases, and their answers to the screen. */
export class Controller {
  #place = null;                          // {location, accuracy, areaName}: GPS, or an area chosen by hand
  #result = null;
  #view = null;
  #chosenId = null;
  #problem = null;
  #asked = { location: false, motion: false };       // told how to switch these on
  #turnstile = 0;

  constructor({ findStores, hiddenStores, presenter, dial, screen, clock }) {
    Object.assign(this, { findStores, hiddenStores, presenter, dial, screen, clock });
    this.compass = new CompassSensor({
      whereabouts: () => this.#place?.location ?? { lat: 22, lon: 79 },
      onHeading: () => this.#aim(), onState: () => this.#paintTrust(),
    });
    this.position = new PositionSensor({ onFix: fix => this.#moveTo({ ...fix, areaName: null }), onProblem: problem => this.#locationOff(problem) });
    this.position.onAllowed(() => { if (this.#problem && !this.#place) this.#followPosition(); });
    this.#listen();
    setInterval(() => this.#refresh(), REFRESH);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.#refresh(); });
  }
  useAreaSearch(areaSearch) { this.areaSearch = areaSearch; }

  chooseArea(area) {
    this.position.stop();
    this.#forget();
    this.#moveTo({ location: area.location, accuracy: 0, areaName: area.name });
    scrollTo({ top: 0 });
  }

  /** The law bans selling alcohol here, always or today. */
  get #isDry() { return !!(this.#result?.dryRegion || this.#result?.dryDay); }

  /* ---------- finding ---------- */
  #forget() { this.#place = this.#result = this.#view = this.#chosenId = null; this.#turnstile++; this.dial.crossOut(false); }
  #moveTo(place) {
    if (!this.#place) this.areaSearch.close();
    this.#place = place; this.#problem = null;
    return this.#refresh();
  }
  async #refresh() {
    if (!this.#place) return;
    const ticket = ++this.#turnstile, { location } = this.#place;
    try {
      const result = await this.findStores.execute({ location, instant: this.clock(), previousId: this.#result?.target?.store.id, chosenId: this.#chosenId });
      if (ticket !== this.#turnstile || !this.#place) return;         // a newer question is on its way
      this.#result = result;
      this.#paint();
    } catch (error) {
      console.error(error);
      if (ticket === this.#turnstile && !this.#result) this.screen.say("Couldn't load the store list. Check your connection and reload.");
    }
  }

  /* ---------- showing ---------- */
  #paint() {
    const { outcome, target, nearby } = this.#result, { areaName } = this.#place;
    this.dial.crossOut(this.#isDry); this.dial.showFace(outcome !== Outcome.ABROAD);
    if (!target) {
      this.#view = null; this.dial.clear();
      if (outcome === Outcome.ABROAD) this.screen.showAbroad(this.presenter.abroad(this.#result.covered));
      else if (outcome === Outcome.DRY) this.screen.showDry(this.presenter.dryState(this.#result.dryRegion));
      else if (outcome === Outcome.DRY_DAY) this.screen.showDry(this.presenter.dryDay(this.#result), nearby.map(n => this.presenter.row(n)), this.presenter.sources(nearby));
      else this.screen.say("No stores found.");
      this.#paintTrust(); return this.#aim();
    }
    this.#view = this.presenter.target(this.#result, areaName);
    const listed = nearby.includes(target) ? nearby : [...nearby, target];
    this.screen.showStore(this.#view, listed.map(n => this.presenter.row(n)), target.store.id, this.presenter.sources([target, ...listed]), areaName);
    this.dial.showDistance(this.#view.number, this.#view.unit);
    this.dial.describe(this.#view.dialLabel);
    this.#paintTrust(); this.#aim();
  }
  #paintTrust() {
    this.dial.dim(this.#isDry || this.compass.isLost || (!!this.#problem && !this.#place) || (!!this.#view && this.compass.state === "idle"));
    // Without a compass an arrow would point the wrong way whenever the phone turns, so there is none
    this.dial.showNeedle(!!this.#view && this.compass.heading !== null);
    if (this.#view) this.screen.showTrust({ compass: this.compass, accuracy: this.#place.accuracy, withInstructions: this.#asked.motion, linkText: this.#view.linkText });
  }
  #aim() {
    const target = this.#view && this.#result.target;
    this.dial.turnTo(this.compass.heading, target ? target.bearing : null);
    if (target) this.screen.showTurn({ target, compass: this.compass, accuracy: this.#place.accuracy, areaName: this.#place.areaName });
  }
  #locationOff(problem) {
    if (this.#place?.areaName) return;
    this.#forget(); this.#problem = problem;
    this.dial.clear(); this.dial.crossOut(false); this.dial.showFace(true); this.dial.dim(true);
    this.screen.showLocationOff(problem, this.#asked.location);
  }

  /* ---------- taps ---------- */
  #followPosition() { this.dial.showFace(true); this.screen.showSearching(); this.position.start(); }
  #listen() {
    $("go").onclick = async () => { await this.compass.start(); this.#followPosition(); stayAwake(); };
    for (const id of ["where", "pick", "pick2", "pick3", "pick4"]) $(id).onclick = () => this.areaSearch.toggle();
    $("gps").onclick = async () => {
      this.#forget();
      if (this.compass.heading === null) await this.compass.start();
      this.#followPosition();
    };
    $("retry").onclick = () => { this.#asked.location = this.#problem === PositionProblem.BLOCKED; this.#followPosition(); };     // asks again where the browser allows it
    $("motion").onclick = async () => { this.#asked.motion = this.compass.isLost; await this.compass.start(); };
    $("all").onclick = () => this.screen.toggleList();
    $("list").onclick = event => {
      const button = event.target.closest("button"); if (!button) return;
      this.#choose(button.dataset.id);
      this.screen.toggleList(false); scrollTo({ top: 0, behavior: "smooth" });
    };
    $("gone").onclick = () => {
      const { store } = this.#result.target;
      this.hiddenStores.hide(store.id); this.#chosenId = null; this.#refresh();
      this.screen.offerUndo(store.name, () => { this.hiddenStores.restore(store.id); this.#choose(store.id); });
    };
  }
  #choose(id) { this.#chosenId = id; show("undo", false); this.#refresh(); }
}
