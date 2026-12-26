import { formatDistance } from "../adapters/presenter.js?v=8e61aab7";
import { compassPoint, shortestTurn } from "../domain/geodesy.js?v=3ba3f3aa";
import { CompassState } from "./compass-sensor.js?v=bd81755e";
import { HOW_TO_ALLOW } from "./device.js?v=5c6946b9";
import { $, element, fill, setText, show } from "./dom.js?v=22148274";
import { PositionProblem } from "./position-sensor.js?v=dd857677";

const PANELS = ["start", "found", "dry", "off", "abroad"];
const ARRIVED = 25, LOCALITY = 1500;      // metres
const UNSURE_COMPASS = 20, ROUGH_FIX = 100;

/** Everything on the page except the dial and the area search. */
export class Screen {
  #isAligned = false;

  #showPanel(name) {
    for (const panel of PANELS) show(panel, panel === name);
    for (const id of ["where", "all"]) show(id, name === "found");
    if (name !== "found") this.#setTurn(" ");
    if (name !== "found" && name !== "dry") this.toggleList(false);
  }

  showStore(view, rows, chosenId, sources, areaName) {
    this.#showPanel("found");
    setText("name", view.name); setText("hours", view.hours); setText("addr", view.detail);
    setText("note", view.note); show("note", !!view.note);
    $("dir").href = view.link;
    show("more", !!view.closerLink); if (view.closerLink) $("more").href = view.closerLink;
    setText("where", areaName ? `Near ${areaName}` : "Change area");
    this.#fillList(rows, chosenId, sources);
    this.say("");
  }
  #fillList(rows, chosenId, sources) {
    setText("sources", sources); show("sources", !!sources);
    fill("list", ...rows.map(row => storeRow(row, row.id === chosenId)));
    show("gone", chosenId !== null);
  }

  /** Selling alcohol is banned. On a dry day the stores are still listed, to see when they open again. */
  showDry({ title, lines }, rows = [], sources = "") {
    this.#showPanel("dry");
    setText("ban", title);
    fill("why", ...lines.filter(Boolean).map(line => element("p", line)));
    show("all", rows.length > 0);
    this.#fillList(rows, null, sources);
    this.say("");
  }

  showAbroad({ title, text }) {
    this.#showPanel("abroad");
    setText("nohere", title); setText("covers", text);
    this.say("");
  }

  showLocationOff(problem, withInstructions) {
    this.#showPanel("off");
    const isBlocked = problem === PositionProblem.BLOCKED, [title, text] = $("off").firstElementChild.children;
    title.textContent = isBlocked ? "Location is off" : "Can't find you";
    text.textContent = isBlocked ? "Google Maps can show stores near you." : "The GPS signal is weak here.";
    setText("retry", isBlocked ? "Turn on location" : "Try again");
    setText("how", HOW_TO_ALLOW.location); show("how", isBlocked && withInstructions);
  }

  /** The line under the button, only when a reading can't be fully trusted. */
  showTrust({ compass, accuracy, withInstructions, linkText }) {
    const { state } = compass;
    show("motion", state === CompassState.BLOCKED || state === CompassState.IDLE);
    setText("dir", compass.isLost && linkText === "Directions" ? "Open in Google Maps" : linkText);
    const text = state === CompassState.NONE ? "No compass on this device. Google Maps can guide you."
      : state === CompassState.BLOCKED ? (withInstructions ? HOW_TO_ALLOW.motion : "")
      : compass.accuracy > UNSURE_COMPASS ? "Compass is unsure. Move your phone in a figure of eight."
      : accuracy > ROUGH_FIX ? `Rough location, within ${formatDistance(accuracy).join(" ")}.` : "";
    setText("fix", text); show("fix", !!text);
  }

  /** "Turn left", "Straight ahead" and so on. */
  showTurn({ target, compass, accuracy, areaName }) {
    let isAligned = false, text;
    if (target.store.isApproximate && target.distance < LOCALITY) text = "Somewhere around here";
    else if (!areaName && target.distance < Math.max(ARRIVED, accuracy)) text = "You're here, look around";
    else if (compass.heading === null) {
      const point = compassPoint(target.bearing);
      text = compass.state === CompassState.WAITING ? " " : `${point[0].toUpperCase()}${point.slice(1)} of ${areaName ? "there" : "you"}`;
    } else {
      const turn = shortestTurn(compass.heading, target.bearing), size = Math.abs(turn);
      isAligned = size < (this.#isAligned ? 9 : 6);              // small dead band so the label doesn't flicker
      text = isAligned ? "Straight ahead" : size > 150 ? "Turn around" : turn > 0 ? "Turn right" : "Turn left";
    }
    this.#setTurn(text, isAligned);
  }
  #setTurn(text, isAligned = false) {
    if (isAligned && !this.#isAligned) navigator.vibrate?.(30);
    this.#isAligned = isAligned;
    $("turn").classList.toggle("on", isAligned);
    setText("turn", text);
  }

  showSearching() {
    if (!$("abroad").hidden) this.#showPanel("start");       // its message covers the line below
    this.#setTurn("Finding you");
  }
  say(text) { setText("msg", text); show("msg", !!text); }
  toggleList(on = $("near").hidden) {
    show("near", on); $("all").setAttribute("aria-expanded", on);
    setText("all", on ? "Hide nearby stores" : "View all nearby stores");
    if (on) $("all").scrollIntoView({ block: "start", behavior: "smooth" });
  }
  offerUndo(name, onUndo) {
    $("undo").firstElementChild.textContent = `${name} hidden.`; show("undo");
    $("undo").lastElementChild.onclick = () => { show("undo", false); onUndo(); };
  }
}

function storeRow(row, isChosen) {
  const button = element("button", element("span", row.name, element("small", row.detail)), element("b", row.distance));
  button.type = "button"; button.dataset.id = row.id; button.setAttribute("aria-pressed", isChosen);
  button.classList.toggle("closed", !row.isOpen);
  return element("li", button);
}
