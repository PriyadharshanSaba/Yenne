// Distances and angles on the Earth. Pure maths, no browser.
const R = 6371008.8, rad = Math.PI / 180;

/** Any angle as 0..360. */
export const normalise = angle => ((angle % 360) + 360) % 360;

/** Signed shortest turn from a to b, -180..180. */
export const shortestTurn = (a, b) => normalise(b - a + 180) - 180;

export function distance(lat1, lon1, lat2, lon2) {
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function bearing(lat1, lon1, lat2, lon2) {
  const d = (lon2 - lon1) * rad, p = lat1 * rad, q = lat2 * rad;
  return normalise(Math.atan2(Math.sin(d) * Math.cos(q),
    Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) / rad);
}

/** Is a point inside a shape made of [lon, lat] rings? Holes count as outside. */
export function isInside(rings, lat, lon) {
  let hit = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[j];
    if ((y1 > lat) !== (y2 > lat) && lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
}

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compassPoint = angle => POINTS[Math.round(normalise(angle) / 45) % 8];
