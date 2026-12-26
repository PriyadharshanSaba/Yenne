import { $, element, fill, show } from "./dom.js?v=22148274";

/** The box for choosing a town or neighbourhood by hand. */
export class AreaSearch {
  #hits = [];
  constructor({ searchAreas, areaRepository, onChoose, onError }) {
    Object.assign(this, { searchAreas, areaRepository, onChoose, onError });
    $("q").oninput = () => this.#render();
    $("find").onsubmit = event => { event.preventDefault(); if (this.#hits[0]) this.#choose(this.#hits[0]); };
    $("hits").onclick = event => { const button = event.target.closest("button"); if (button) this.#choose(this.#hits[button.dataset.i]); };
  }
  toggle() {
    if (!$("find").hidden) return this.close();
    show("find"); $("q").focus(); $("find").scrollIntoView({ block: "center" });
    this.areaRepository.load(() => this.#render()).catch(() => this.onError("Couldn't load the area list. Check your connection."));
  }
  close() { show("find", false); }

  #choose(area) { $("q").value = ""; fill("hits"); this.close(); this.onChoose(area); }
  #render() {
    const text = $("q").value;
    this.#hits = this.searchAreas.execute(text);
    fill("hits", ...this.#hits.map((area, i) => {
      const button = element("button", element("span", area.name, element("small", area.within)));
      button.type = "button"; button.dataset.i = i;
      return element("li", button);
    }));
    if (text.trim().length > 1 && !this.#hits.length) $("hits").append(element("li", this.areaRepository.isComplete ? "No area by that name." : "Searching"));
  }
}
