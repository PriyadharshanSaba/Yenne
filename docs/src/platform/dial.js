import { shortestTurn } from "../domain/geodesy.js?v=3ba3f3aa";
import { $ } from "./dom.js?v=22148274";

/** The compass face: a rose that turns with the phone and a needle that points at the store. */
export class Dial {
  #shown = { rose: 0, needle: 0 };        // degrees on screen, unwrapped so they never spin the long way
  #wanted = { rose: 0, needle: 0 };
  #lastFrame = 0;
  #isRunning = false;
  #stillness = matchMedia("(prefers-reduced-motion: reduce)");

  constructor() { this.#drawRose(); }

  turnTo(heading, bearing) {
    this.#wanted.rose = -(heading ?? 0);
    if (bearing !== null) this.#wanted.needle = bearing - (heading ?? 0);
    if (this.#isRunning) return;
    this.#isRunning = true; this.#lastFrame = performance.now();
    requestAnimationFrame(this.#frame);
  }
  showDistance(number, unit) { $("num").textContent = number; $("unit").textContent = unit; $("mug").classList.remove("big"); }
  /** Nothing to point at: the mug fills the middle. */
  clear() {
    $("num").textContent = $("unit").textContent = "";
    $("mug").classList.add("big"); this.showNeedle(false); this.describe("Compass");
  }
  showNeedle(on) { $("needle").toggleAttribute("hidden", !on); }
  dim(on) { $("dial").classList.toggle("off", on); }
  /** Without its face, only the mug is left. */
  showFace(on) { $("dial").classList.toggle("bare", !on); }
  /** A mug with a line through it: no alcohol here today. */
  crossOut(on) { $("dial").classList.toggle("dry", on); }
  describe(text) { $("dial").setAttribute("aria-label", text); }

  #frame = now => {
    const seconds = Math.min(.1, (now - this.#lastFrame) / 1000 || .016); this.#lastFrame = now;
    let isMoving = false;
    for (const part of ["rose", "needle"]) {
      const gap = shortestTurn(this.#shown[part], this.#wanted[part]), size = Math.abs(gap);
      // Heavy smoothing for jitter, quick response for real turns
      const rate = this.#stillness.matches ? 1e3 : 3 + Math.min(14, size * .6);
      this.#shown[part] += gap * (1 - Math.exp(-rate * seconds));
      if (size > .05) isMoving = true;
      $(part).setAttribute("transform", `rotate(${this.#shown[part].toFixed(2)})`);
    }
    if (isMoving) requestAnimationFrame(this.#frame); else this.#isRunning = false;
  };
  #drawRose() {
    let marks = "";
    for (let a = 0; a < 360; a += 2) marks += `<path${a % 30 ? "" : ' class="big"'} d="M0-198V-183" transform="rotate(${a})"/>`;
    for (let a = 0; a < 360; a += 30) marks += `<text class="deg" y="-165" transform="rotate(${a})">${a}</text>`;
    ["N", "E", "S", "W"].forEach((point, i) => { marks += `<text class="pt" y="-137" transform="rotate(${i * 90})">${point}</text>`; });
    $("rose").innerHTML = marks;
  }
}
