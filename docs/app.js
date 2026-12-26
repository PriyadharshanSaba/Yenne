import { mod, turn, distance, bearing, declination, inside, headingFrom, formatDistance, compassPoint } from "./geo.js?v=ed7adbb5";

const $ = id => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };
/** replaceChildren for phones that predate it */
const fill = (el, ...kids) => { el.textContent = ""; el.append(...kids); };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("yenne." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("yenne." + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const S = {
  shops: null,        // [{id, name, lat, lon, ...}]
  dry: {},            // {state: outline} where alcohol may not be sold
  me: null,           // {lat, lon, acc, label?}  label = chosen by hand
  heading: null,      // true-north degrees, or null when there is no compass
  headingAcc: null,
  target: null,
  pinned: false,      // person picked this shop, so don't switch to a nearer one
  gone: new Set(store.get("gone", [])),
  watch: null,
};

/* ---------- dial ---------- */
{
  let r = "";
  for (let a = 0; a < 360; a += 2)
    r += `<path${a % 30 ? "" : ' class="big"'} d="M0-198V-183" transform="rotate(${a})"/>`;
  for (let a = 0; a < 360; a += 30) r += `<text class="deg" y="-165" transform="rotate(${a})">${a}</text>`;
  ["N", "E", "S", "W"].forEach((t, i) => { r += `<text class="pt" y="-137" transform="rotate(${i * 90})">${t}</text>`; });
  $("rose").innerHTML = r;
}
const pose = { rose: 0, needle: 0 };  // degrees on screen, unwrapped so they never spin the long way
const goal = { rose: 0, needle: 0 };
const still = matchMedia("(prefers-reduced-motion: reduce)");
let last = 0, running = false;
function frame(t) {
  const dt = Math.min(.1, (t - last) / 1000 || .016); last = t;
  let moving = false;
  for (const k of ["rose", "needle"]) {
    const d = turn(pose[k], goal[k]), a = Math.abs(d);
    // Heavy smoothing for jitter, quick response for real turns
    const rate = still.matches ? 1e3 : 3 + Math.min(14, a * .6);
    pose[k] += d * (1 - Math.exp(-rate * dt));
    if (a > .05) moving = true;
    $(k).setAttribute("transform", `rotate(${pose[k].toFixed(2)})`);
  }
  if (moving) requestAnimationFrame(frame); else running = false;
}
function aim() {
  const h = S.heading ?? 0;
  goal.rose = -h;
  if (S.target && S.me) goal.needle = S.target.b - h;
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  tellTurn();
}
let aligned = false;
function tellTurn() {
  if (!S.target || !S.me) return;
  const el = $("turn");
  let text, on = false;
  if (S.target.kind === "approx" && S.target.d < 1500) text = "Somewhere around here";
  else if (!S.me.label && S.target.d < Math.max(25, S.me.acc)) text = "You're here, look around";
  else if (S.heading == null) text = S.compass === "waiting" ? " " : `${compassPoint(S.target.b).replace(/^./, c => c.toUpperCase())} of ${S.me.label ? "there" : "you"}`;
  else {
    const t = turn(S.heading, S.target.b), a = Math.abs(t);
    on = a < (aligned ? 9 : 6);       // small dead band so the label doesn't flicker
    text = on ? "Straight ahead" : a > 150 ? "Turn around" : t > 0 ? "Turn right" : "Turn left";
  }
  if (on && !aligned) navigator.vibrate?.(30);
  aligned = on;
  el.classList.toggle("on", on);
  if (el.textContent !== text) el.textContent = text;
}

/* ---------- compass ---------- */
let gotAbsolute = false;
function onOrientation(e) {
  let h; const was = S.headingAcc;
  if (typeof e.webkitCompassHeading === "number") {         // iPhone
    if (e.webkitCompassAccuracy < 0) return;                 // not calibrated yet
    h = e.webkitCompassHeading; S.headingAcc = e.webkitCompassAccuracy;
  } else if ((e.absolute || e.type === "deviceorientationabsolute") && e.alpha != null) {
    if (e.type === "deviceorientationabsolute") gotAbsolute = true;
    else if (gotAbsolute) return;
    h = headingFrom(e.alpha, e.beta, e.gamma);
  } else return;                                             // relative angles can't find north
  const at = S.me ?? { lat: 22, lon: 79 };
  const first = S.heading == null;
  S.heading = mod(h + (screen.orientation?.angle ?? window.orientation ?? 0) + declination(at.lat, at.lon));
  if (first) setCompass("on"); else if (S.headingAcc !== was) paintFix();
  aim();
}
/* S.compass: undefined until asked, then "waiting", "on", "blocked" (refused) or "none" (no sensor) */
function setCompass(state) {
  S.compass = state;
  $("dial").classList.toggle("off", state === "blocked" || state === "none" || (!!S.off && !S.me));
  if (S.me) { paintFix(); aim(); }
}
async function startCompass() {
  const D = window.DeviceOrientationEvent;
  if (!D) return setCompass("none");
  if (S.compass === "on" || S.compass === "waiting") return;
  try {
    // true asks for the magnetic sensor as well (Chrome). iPhone ignores it. Older browsers don't ask at all.
    if (D.requestPermission && await D.requestPermission(true) !== "granted") return setCompass("blocked");
  } catch { return setCompass("blocked"); }
  setCompass("waiting");
  window.addEventListener("deviceorientationabsolute", onOrientation);
  window.addEventListener("deviceorientation", onOrientation);
  // Permission can be given and still no reading arrive: phones without the sensor, and some in-app browsers
  setTimeout(() => { if (S.heading == null) setCompass("none"); }, 2500);
}

/* ---------- location ---------- */
const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const BROWSER = /CriOS/.test(UA) ? "Chrome" : /FxiOS/.test(UA) ? "Firefox" : /EdgiOS/.test(UA) ? "Edge" : "Safari Websites";
const HOW = {
  location: IOS ? `Open Settings, Privacy & Security, Location Services. Turn it on, then set ${BROWSER} to While Using. Come back and reload this page.`
    : "Turn on Location in your phone's quick settings. Then tap the icon beside the web address, open Permissions and allow Location.",
  motion: IOS ? "Close this tab, open the page again and tap Allow when asked for motion."
    : "Tap the icon beside the web address, open Permissions and allow Motion sensors. Then reload this page.",
};
function startGps(precise = true) {
  if (!navigator.geolocation) return locationOff("blocked");
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  $("turn").textContent = "Finding you";
  S.watch = navigator.geolocation.watchPosition(p => {
    const c = p.coords;
    S.me = { lat: c.latitude, lon: c.longitude, acc: c.accuracy };
    S.off = null; show("msg", false); show("find", false);
    update();
  }, e => {
    if (e.code !== 1 && S.me) return;                 // a dropped fix: keep the last one
    if (e.code !== 1 && precise) return startGps(false);  // no satellites indoors: settle for wifi and cell towers
    locationOff(e.code === 1 ? "blocked" : "nofix");
  }, { enableHighAccuracy: precise, maximumAge: precise ? 2000 : 60000, timeout: precise ? 12000 : 10000 });
}
function locationOff(why) {
  if (S.me && S.me.label) return;
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  S.watch = null; S.me = null; S.target = null; S.off = why;
  const [h, p] = $("off").firstElementChild.children, blocked = why === "blocked";
  h.textContent = blocked ? "Location is off" : "Can't find you";
  p.textContent = blocked ? "Google Maps can show shops near you." : "The GPS signal is weak here.";
  $("retry").textContent = blocked ? "Turn on location" : "Try again";
  $("turn").textContent = " "; $("turn").classList.remove("on");
  $("num").textContent = $("unit").textContent = ""; $("mug").classList.add("big"); $("needle").setAttribute("hidden", "");
  for (const id of ["start", "found", "dry", "near", "where"]) show(id, false);
  $("how").textContent = HOW.location; show("how", blocked && !!S.howLocation);
  show("off"); $("dial").classList.add("off");
}
function say(text) { $("msg").textContent = text; show("msg"); }

/* ---------- shops ---------- */
async function loadShops() {
  const get = async f => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error(r.status); return r.json(); };
  const [{ fields, rows }, dry] = await Promise.all([get("shops"), get("dry")]);
  S.dry = dry;
  const ids = new Set();
  S.shops = rows.map(r => {
    const s = Object.fromEntries(fields.map((f, i) => [f, r[i]]));
    s.id = `${s.lat},${s.lon}`;
    if (ids.has(s.id)) s.id += "," + s.name;       // two shops in one building
    ids.add(s.id); return s;
  });
}
loadShops().then(() => update(), () => say("Couldn't load the shop list. Check your connection and reload."));

function update() {
  if (!S.me || !S.shops) return;
  const dry = Object.keys(S.dry).find(k => inside(S.dry[k], S.me.lat, S.me.lon));
  if (dry) return dryState(dry);
  for (const s of S.shops) {
    s.d = distance(S.me.lat, S.me.lon, s.lat, s.lon);
    s.b = bearing(S.me.lat, S.me.lon, s.lat, s.lon);
  }
  const open = S.shops.filter(s => !S.gone.has(s.id)).sort((a, b) => rank(a) - rank(b));
  if (!open.length) return;
  const best = open[0], t = S.target;
  // Between two equally near shops, GPS noise shouldn't make the needle jump
  const keep = t && !S.gone.has(t.id) && (S.pinned || rank(t) < rank(best) + Math.min(40, best.d * .1));
  if (!keep) { S.target = best; S.pinned = false; }
  paint(open); aim();
}
/** Distance, with a handicap for shops known only by locality so an exact one nearby comes first */
const rank = s => s.d + (s.kind === "approx" ? 1500 : 0);
const FAR = 20000;          // metres: beyond this the list surely has a gap, so the button searches instead
const DOUBT = { unconfirmed: "Unconfirmed", approx: "Approximate" };
function dryState(name) {
  S.target = null; S.pinned = false;
  $("dry").querySelector("h2").textContent = `${name} is a dry state`;
  $("turn").textContent = " "; $("turn").classList.remove("on"); aligned = false;
  $("num").textContent = $("unit").textContent = ""; $("mug").classList.add("big"); $("needle").setAttribute("hidden", "");
  for (const id of ["start", "found", "off", "near", "where", "msg"]) show(id, false);
  show("dry"); $("dial").classList.toggle("off", S.compass === "blocked" || S.compass === "none"); $("dial").setAttribute("aria-label", "Compass"); aim();
}
function paint(open) {
  const s = S.target, [n, u] = formatDistance(s.d);
  show("start", false); show("off", false); show("dry", false); show("found"); show("near"); show("where"); $("mug").classList.remove("big");
  $("num").textContent = n; $("unit").textContent = u;
  $("name").textContent = s.name;
  $("addr").textContent = [DOUBT[s.kind], s.address, s.area, s.district].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
  const search = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  const around = search(S.me.label ? `wine shop near ${S.me.label}` : "wine shop near me");
  $("dir").href = s.d > FAR ? around : s.kind === "approx" ? search([s.name, s.address || s.area, s.district].filter(Boolean).join(", ")) : `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;
  // The list is thin away from cities, so a far result is often not the nearest shop
  $("more").href = around; show("more", s.d > 3000 && s.d <= FAR);
  $("where").textContent = S.me.label ? `Near ${S.me.label}` : "Change area";
  $("dial").setAttribute("aria-label", `${s.name} is ${n} ${u} to the ${compassPoint(s.b)}`);
  paintFix();
  if (s.d > FAR) say("There is probably a closer shop that isn't on this list."); else show("msg", false);
  const rows = open.slice(0, 10);
  if (!rows.includes(s)) rows.push(s);
  fill($("list"), ...rows.map(x => {
    const li = document.createElement("li"), b = document.createElement("button"), l = document.createElement("span"),
      sm = document.createElement("small"), k = document.createElement("b");
    b.type = "button"; b.dataset.id = x.id; b.setAttribute("aria-pressed", x === s);
    sm.textContent = (x.area || (x.kind === "approx" && x.address) || x.district) + (DOUBT[x.kind] ? ", " + DOUBT[x.kind].toLowerCase() : ""); l.append(x.name, sm); k.textContent = formatDistance(x.d).join(" ");
    b.append(l, k); li.append(b); return li;
  }));
}
function paintFix() {
  if (!S.me || !S.target) return;
  const lost = S.compass === "blocked" || S.compass === "none" || (!S.compass && S.heading == null);
  // Without a compass an arrow would point the wrong way whenever the phone turns, so there is none
  if (S.heading == null) $("needle").setAttribute("hidden", ""); else $("needle").removeAttribute("hidden");
  $("dial").classList.toggle("off", lost);
  $("dir").textContent = S.target.d > FAR ? "Search Google Maps" : lost || S.target.kind === "approx" ? "Open in Google Maps" : "Directions";
  show("motion", S.compass === "blocked" || !S.compass);
  // Say something only when the reading can't be fully trusted
  const text = S.compass === "none" ? "No compass on this device. Google Maps can guide you."
    : S.compass === "blocked" ? (S.howMotion ? HOW.motion : "")
    : S.headingAcc > 20 ? "Compass is unsure. Move your phone in a figure of eight."
    : S.me.acc > 100 ? `Rough location, within ${formatDistance(S.me.acc).join(" ")}.` : "";
  $("fix").textContent = text; show("fix", !!text);
}

/* ---------- area search ---------- */
let places = null, hoods = null, where = [], hits = [];
const ALIAS = { bangalore: "bengaluru", mysore: "mysuru", mangalore: "mangaluru", hubli: "hubballi", belgaum: "belagavi", gulbarga: "kalaburagi", bellary: "ballari", shimoga: "shivamogga", bijapur: "vijayapura", tumkur: "tumakuru", hospet: "hosapete", chikmagalur: "chikkamagaluru", davangere: "davanagere", coorg: "madikeri",
  bombay: "mumbai", calcutta: "kolkata", madras: "chennai", poona: "pune", trivandrum: "thiruvananthapuram", cochin: "kochi", calicut: "kozhikode", alleppey: "alappuzha", trichur: "thrissur", palghat: "palakkad", quilon: "kollam", cannanore: "kannur", pondicherry: "puducherry", pondy: "puducherry", vizag: "visakhapatnam", vijaywada: "vijayawada", trichy: "tiruchirappalli", tanjore: "thanjavur", tuticorin: "thoothukudi", ooty: "udhagamandalam", allahabad: "prayagraj", benares: "varanasi", banaras: "varanasi", gauhati: "guwahati", simla: "shimla", baroda: "vadodara", aurangabad: "chhatrapatisambhajinagar", panjim: "panaji", goa: "panaji", rajahmundry: "rajamahendravaram", berhampur: "brahmapur", balasore: "baleshwar", ahmednagar: "ahilyanagar" };
async function openSearch() {
  show("find");
  const get = async f => (await fetch(`data/${f}.json`)).json();
  try {
    if (!places) { const p = await get("places"); where = p.where; places = p.rows; }
    search();
    if (!hoods) { hoods = await get("hoods"); places = places.concat(hoods); search(); }      // bigger, so towns come first
  } catch { say("Couldn't load the area list. Check your connection."); }
}
const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function search() {
  let q = plain($("q").value); q = ALIAS[q] ?? q;
  const score = p => { const n = p[5] || (p[5] = plain(p[0])); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9; };
  hits = q.length < 2 || !places ? [] : places.map(p => [score(p), p]).filter(x => x[0] < 9)
    .sort((a, b) => (a[0] > 1) - (b[0] > 1) || a[1][4] - b[1][4] || a[0] - b[0]).slice(0, 7).map(x => x[1]);
  fill($("hits"), ...hits.map((p, i) => {
    const li = document.createElement("li"), b = document.createElement("button"), sp = document.createElement("span"), sm = document.createElement("small");
    b.type = "button"; b.dataset.i = i; sm.textContent = where[p[1]]; sp.append(p[0], sm); b.append(sp); li.append(b); return li;
  }));
  if (q.length > 1 && places && !hits.length) { const li = document.createElement("li"); li.textContent = hoods ? "No area by that name in India." : "Searching"; $("hits").append(li); }
}
function choose(p) {
  if (S.watch != null) { navigator.geolocation.clearWatch(S.watch); S.watch = null; }
  S.me = { lat: p[2], lon: p[3], acc: 0, label: p[0] };
  S.target = null; S.pinned = false;
  $("q").value = ""; fill($("hits")); show("find", false); show("msg", false);
  update(); scrollTo({ top: 0 });
}

/* ---------- controls ---------- */
let lock = null;
async function stayAwake() { try { lock = await navigator.wakeLock?.request("screen"); } catch { /* optional */ } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && lock) stayAwake(); });

$("go").onclick = async () => {
  await startCompass();        // iPhone only allows this straight from a tap
  startGps(); stayAwake();
};
$("where").onclick = $("pick").onclick = $("pick2").onclick = $("pick3").onclick = () => { if ($("find").hidden) { openSearch(); $("q").focus(); $("find").scrollIntoView({ block: "center" }); } else show("find", false); };
$("gps").onclick = async () => { S.me = null; S.target = null; S.pinned = false; if (S.heading == null) await startCompass(); startGps(); };
$("retry").onclick = () => {
  S.howLocation = S.off === "blocked";
  startGps();                  // asks again where the browser allows it
};
$("motion").onclick = async () => {
  S.howMotion = S.compass === "blocked";
  await startCompass();
};
// Location switched on in settings while the page was open: carry on without a reload
try {
  navigator.permissions.query({ name: "geolocation" }).then(p => { p.onchange = () => { if (p.state === "granted" && S.off && !S.me) startGps(); }; }, () => {});
} catch { /* older browsers */ }
$("q").oninput = search;
$("find").onsubmit = e => { e.preventDefault(); if (hits[0]) choose(hits[0]); };
$("hits").onclick = e => { const b = e.target.closest("button"); if (b) choose(hits[b.dataset.i]); };
$("list").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  S.target = S.shops.find(s => s.id === b.dataset.id); S.pinned = true; $("near").open = false;
  update(); scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
};
$("gone").onclick = () => {
  const s = S.target; S.gone.add(s.id); store.set("gone", [...S.gone]); S.pinned = false;
  $("undo").firstElementChild.textContent = `${s.name} hidden.`; show("undo");
  $("undo").lastElementChild.onclick = () => { S.gone.delete(s.id); store.set("gone", [...S.gone]); S.target = s; show("undo", false); update(); };
  update();
};
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
