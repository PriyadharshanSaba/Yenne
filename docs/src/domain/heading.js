import { normalise } from "./geodesy.js?v=3ba3f3aa";
const rad = Math.PI / 180;

/** Compass heading from W3C orientation angles (absolute frame).
 *  Uses the phone's top edge while it lies flat and blends to the back camera
 *  as it is held upright, where the top edge points at the sky. */
export function headingFrom(alpha, beta, gamma) {
  const [a, b, g] = [alpha * rad, beta * rad, gamma * rad];
  const { sin, cos } = Math;
  const t = Math.min(1, Math.max(0, (Math.abs(beta) - 45) / 30)), w = t * t * (3 - 2 * t);
  const east = (1 - w) * (-sin(a) * cos(b)) + w * (-cos(a) * sin(g) - sin(a) * sin(b) * cos(g));
  const north = (1 - w) * (cos(a) * cos(b)) + w * (-sin(a) * sin(g) + cos(a) * sin(b) * cos(g));
  return normalise(Math.atan2(east, north) / rad);
}

// Magnetic north is not true north. Each entry is a cubic fitted to the World Magnetic Model for mid-2027,
// within 0.15 degrees of it inside the box. Refit every few years.
// Terms: 1, x, x2, x3, y, y2, y3, xy, xy2, x2y with x = lat - lat0 and y = lon - lon0.
const FITS = [
  { box: [6, 67, 38, 98], at: [22, 82], k: [0.001295, 0.1228, 0.001496, 6.974e-5, -0.04939, -6.672e-5, -2.696e-5, -0.007452, -1.962e-4, -4.161e-5] },   // India
  { box: [46.5, 5, 55.5, 16], at: [51, 10], k: [4.264, 0.05887, 6.428e-4, 8.244e-5, 0.2585, -0.002373, 3.513e-5, 0.01271, 5.101e-5, 3.654e-4] },       // Germany
  { box: [-47.7, 166, -34, 179], at: [-41, 173], k: [22.87, -0.7276, 0.01823, -4.585e-4, 0.1571, -0.005665, 5.679e-05, -5.25e-4, 1.211e-4, -1.771e-4] },   // New Zealand
  { box: [-44.8, -177.5, -43.3, -175.5], at: [-44, -176.5], k: [26.3, -0.8293, 0.01958, -5.375e-4, 0.05411, -0.003851, 6.336e-05, 0.002617, 7.05e-05, -2.664e-4] },   // Chatham Islands
];
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const outside = ([south, west, north, east], lat, lon) => Math.abs(lat - clamp(lat, south, north)) + Math.abs(lon - clamp(lon, west, east));

/** Degrees that magnetic north lies east of true north. Outside every box, the edge of the closest one. */
export function declination({ lat, lon }) {
  const { box, at, k } = FITS.reduce((a, b) => outside(a.box, lat, lon) <= outside(b.box, lat, lon) ? a : b);
  const x = clamp(lat, box[0], box[2]) - at[0], y = clamp(lon, box[1], box[3]) - at[1];
  return [1, x, x * x, x ** 3, y, y * y, y ** 3, x * y, x * y * y, x * x * y].reduce((sum, term, i) => sum + term * k[i], 0);
}
