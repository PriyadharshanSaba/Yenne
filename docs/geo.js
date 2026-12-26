// Pure maths: no DOM, so it runs under `node --test` too.
const R = 6371008.8, rad = Math.PI / 180;
export const mod = a => ((a % 360) + 360) % 360;
/** Signed shortest turn from a to b, -180..180. */
export const turn = (a, b) => mod(b - a + 180) - 180;

export function distance(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * rad / 2) ** 2 +
    Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin((lo2 - lo1) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export function bearing(la1, lo1, la2, lo2) {
  const d = (lo2 - lo1) * rad, p = la1 * rad, q = la2 * rad;
  return mod(Math.atan2(Math.sin(d) * Math.cos(q),
    Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d)) / rad);
}
/** Magnetic declination over India: cubic fitted to the World Magnetic Model
 *  for mid-2027, within 0.15 degrees of it from Kanyakumari to Ladakh and Kutch to Arunachal. */
export function declination(la, lo) {
  const x = Math.min(38, Math.max(6, la)) - 22, y = Math.min(98, Math.max(67, lo)) - 82;
  return 0.001295 + x * (0.1228 + x * (0.001496 + x * 6.974e-5)) + y * (-0.04939 + y * (-6.672e-5 - y * 2.696e-5)) +
    x * y * (-0.007452 - 1.962e-4 * y - 4.161e-5 * x);
}
/** Is a point inside a shape made of [lon, lat] rings? Holes count as outside. */
export function inside(rings, la, lo) {
  let hit = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[i], [x2, y2] = r[j];
    if ((y1 > la) !== (y2 > la) && lo < (x2 - x1) * (la - y1) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
}

/** Compass heading from W3C orientation angles (absolute frame).
 *  Uses the phone's top edge while it lies flat and blends to the back camera
 *  as it is held upright, where the top edge points at the sky. */
export function headingFrom(alpha, beta, gamma) {
  const [a, b, g] = [alpha * rad, beta * rad, gamma * rad];
  const { sin, cos } = Math;
  const t = Math.min(1, Math.max(0, (Math.abs(beta) - 45) / 30)), w = t * t * (3 - 2 * t);
  const e = (1 - w) * (-sin(a) * cos(b)) + w * (-cos(a) * sin(g) - sin(a) * sin(b) * cos(g));
  const n = (1 - w) * (cos(a) * cos(b)) + w * (-sin(a) * sin(g) + cos(a) * sin(b) * cos(g));
  return mod(Math.atan2(e, n) / rad);
}
export function formatDistance(m) {
  if (m < 995) return [String(m < 100 ? Math.round(m) : Math.round(m / 10) * 10), "m"];
  const k = m / 1000;
  return [k < 10 ? k.toFixed(2) : k < 100 ? k.toFixed(1) : String(Math.round(k)), "km"];
}
export const compassPoint = b => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(mod(b) / 45) % 8];
