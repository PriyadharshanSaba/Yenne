import { mod, turn, distance, bearing, declination, headingFrom, formatDistance, compassPoint } from "./geo.js?v=a3444ede";

const $ = id => document.getElementById(id);
const show = (id, on = true) => { $(id).hidden = !on; };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("yenne." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("yenne." + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const S = {
  shops: null,        // [{id, name, lat, lon, ...}]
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
  if (!S.me.label && S.target.d < Math.max(25, S.me.acc)) text = "You're here, look around";
  else if (S.heading == null) text = `Head ${compassPoint(S.target.b)}`;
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
  const at = S.me ?? { lat: 12.97, lon: 77.59 };
  const first = S.heading == null;
  S.heading = mod(h + (screen.orientation?.angle ?? window.orientation ?? 0) + declination(at.lat, at.lon));
  if (first || S.headingAcc !== was) paintFix();
  aim();
}
async function startCompass() {
  const D = window.DeviceOrientationEvent;
  if (!D) return;
  try { if (D.requestPermission && await D.requestPermission() !== "granted") { S.blocked = true; return; } } catch { S.blocked = true; return; }
  S.blocked = false;
  window.addEventListener("deviceorientationabsolute", onOrientation);
  window.addEventListener("deviceorientation", onOrientation);
}

/* ---------- location ---------- */
function startGps() {
  if (!navigator.geolocation) return noGps("This browser can't share your location.");
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  $("turn").textContent = "Finding you";
  S.watch = navigator.geolocation.watchPosition(p => {
    const c = p.coords;
    S.me = { lat: c.latitude, lon: c.longitude, acc: c.accuracy };
    show("msg", false); show("find", false);
    update();
  }, e => {
    if (e.code !== 1 && S.me) return;    // a dropped fix: keep the last one
    noGps(e.code === 1 ? "Location is blocked for this page. Allow it in your browser settings, or enter an area below."
      : "Couldn't get a GPS fix. Try outdoors, or enter an area below.");
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}
function noGps(text) {
  if (S.me?.label) return;
  if (S.watch != null) navigator.geolocation.clearWatch(S.watch);
  S.watch = null; $("turn").textContent = " ";
  say(text); openSearch();
}
function say(text) { $("msg").textContent = text; show("msg"); }

/* ---------- shops ---------- */
async function loadShops() {
  const res = await fetch("data/shops.json");
  if (!res.ok) throw new Error(res.status);
  const { fields, rows } = await res.json();
  S.shops = rows.map(r => {
    const s = Object.fromEntries(fields.map((f, i) => [f, r[i]]));
    s.id = `${s.lat},${s.lon}`; return s;
  });
  
}
loadShops().then(() => update(), () => say("Couldn't load the shop list. Check your connection and reload."));

function update() {
  if (!S.me || !S.shops) return;
  for (const s of S.shops) {
    s.d = distance(S.me.lat, S.me.lon, s.lat, s.lon);
    s.b = bearing(S.me.lat, S.me.lon, s.lat, s.lon);
  }
  const open = S.shops.filter(s => !S.gone.has(s.id)).sort((a, b) => a.d - b.d);
  if (!open.length) return;
  const best = open[0], t = S.target;
  // Between two equally near shops, GPS noise shouldn't make the needle jump
  const keep = t && !S.gone.has(t.id) && (S.pinned || t.d < best.d + Math.min(40, best.d * .1));
  if (!keep) { S.target = best; S.pinned = false; }
  paint(open); aim();
}
function paint(open) {
  const s = S.target, [n, u] = formatDistance(s.d);
  show("start", false); show("found"); show("near"); show("where"); $("needle").removeAttribute("hidden"); $("mug").classList.remove("big");
  $("num").textContent = n; $("unit").textContent = u;
  $("name").textContent = s.name;
  $("addr").textContent = [s.address, s.area, s.district].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
  $("dir").href = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;
  $("where").textContent = S.me.label ? `Near ${S.me.label}` : "Change area";
  $("dial").setAttribute("aria-label", `${s.name} is ${n} ${u} to the ${compassPoint(s.b)}`);
  paintFix();
  if (open[0].d > 60000) say("No listed shop within 60 km. This list only covers Karnataka so far."); else show("msg", false);
  const rows = open.slice(0, 10);
  if (!rows.includes(s)) rows.push(s);
  $("list").replaceChildren(...rows.map(x => {
    const li = document.createElement("li"), b = document.createElement("button"), l = document.createElement("span"),
      sm = document.createElement("small"), k = document.createElement("b");
    b.type = "button"; b.dataset.id = x.id; b.setAttribute("aria-pressed", x === s);
    sm.textContent = x.area || x.district; l.append(x.name, sm); k.textContent = formatDistance(x.d).join(" ");
    b.append(l, k); li.append(b); return li;
  }));
}
function paintFix() {
  if (!S.me) return;
  // Say something only when the reading can't be fully trusted
  const text = S.heading == null ? (S.blocked ? "Compass is blocked. Allow motion access in browser settings." : "No compass found. The top of the dial is north.")
    : S.headingAcc > 20 ? "Compass is unsure. Move your phone in a figure of eight."
    : S.me.acc > 100 ? `Rough location, within ${formatDistance(S.me.acc).join(" ")}.` : "";
  $("fix").textContent = text; show("fix", !!text);
}

/* ---------- area search ---------- */
let places = null, hits = [];
const ALIAS = { bangalore: "bengaluru", mysore: "mysuru", mangalore: "mangaluru", hubli: "hubballi", belgaum: "belagavi", gulbarga: "kalaburagi", bellary: "ballari", shimoga: "shivamogga", bijapur: "vijayapura", tumkur: "tumakuru", hospet: "hosapete", chikmagalur: "chikkamagaluru", davangere: "davanagere", coorg: "madikeri" };
async function openSearch() {
  show("find");
  try { places ??= await (await fetch("data/places.json")).json(); } catch { say("Couldn't load the area list. Check your connection."); }
  search();
}
const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function search() {
  let q = plain($("q").value); q = ALIAS[q] ?? q;
  const score = p => { const n = plain(p[0]); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9; };
  hits = q.length < 2 || !places ? [] : places.map(p => [score(p), p]).filter(x => x[0] < 9)
    .sort((a, b) => a[0] - b[0] || a[1][4] - b[1][4]).slice(0, 7).map(x => x[1]);
  $("hits").replaceChildren(...hits.map((p, i) => {
    const li = document.createElement("li"), b = document.createElement("button"), sp = document.createElement("span"), sm = document.createElement("small");
    b.type = "button"; b.dataset.i = i; sm.textContent = p[1]; sp.append(p[0], sm); b.append(sp); li.append(b); return li;
  }));
  if (q.length > 1 && places && !hits.length) { const li = document.createElement("li"); li.textContent = "No area by that name in Karnataka."; $("hits").append(li); }
}
function choose(p) {
  if (S.watch != null) { navigator.geolocation.clearWatch(S.watch); S.watch = null; }
  S.me = { lat: p[2], lon: p[3], acc: 0, label: p[0] };
  S.target = null; S.pinned = false;
  $("q").value = ""; $("hits").replaceChildren(); show("find", false); show("msg", false);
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
$("where").onclick = $("pick").onclick = () => { if ($("find").hidden) { openSearch(); $("q").focus(); $("find").scrollIntoView({ block: "center" }); } else show("find", false); };
$("gps").onclick = async () => { S.me = null; S.target = null; S.pinned = false; if (S.heading == null) await startCompass(); startGps(); };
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
