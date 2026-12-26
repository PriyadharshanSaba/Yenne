import { searchKey } from "../domain/area.js?v=05a438ef";

const LIMIT = 7;
/** The very name that was typed counts as this much bigger. Not more, or a hamlet called "Mun" would hide Munich. */
const EXACT_BONUS = 6;
const Match = { EXACT: 0, START: 1, INSIDE: 2, NONE: 9 };
function match(area, key) {
  if (area.key === key) return Match.EXACT;
  if (area.key.startsWith(key)) return Match.START;
  return area.key.includes(key) ? Match.INSIDE : Match.NONE;
}

const rank = ({ area, score }) => area.weight - (score === Match.EXACT ? EXACT_BONUS : 0);

/** Finds towns and neighbourhoods by name. Port: areaRepository.loaded() and areaRepository.otherName(key). */
export class SearchAreas {
  constructor(areaRepository) { this.areaRepository = areaRepository; }

  execute(text) {
    const typed = searchKey(text), key = this.areaRepository.otherName(typed) ?? typed;
    if (key.length < 2) return [];
    return this.areaRepository.loaded().map(area => ({ area, score: match(area, key) })).filter(m => m.score < Match.NONE)
      .sort((a, b) => (a.score > Match.START) - (b.score > Match.START) || rank(a) - rank(b) || a.score - b.score)
      .slice(0, LIMIT).map(m => m.area);
  }
}
