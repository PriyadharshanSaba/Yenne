// Puts a content hash on each css/js link, so a browser can never pair a new page with an old file.
// Run `npm run stamp` after editing anything in docs/. `npm test` fails if it was forgotten.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const file = n => new URL(`../docs/${n}`, import.meta.url);
const hash = s => createHash("sha256").update(s).digest("hex").slice(0, 8);
const link = (text, name, h) => text.replace(new RegExp(`(["/])${name.replace(".", "\\.")}(\\?v=\\w+)?"`), `$1${name}?v=${h}"`);
export function stamped() {
  const read = n => readFileSync(file(n), "utf8");
  const app = link(read("app.js"), "geo.js", hash(read("geo.js")));
  let html = link(read("index.html"), "style.css", hash(read("style.css")));
  html = link(html, "app.js", hash(app));
  return { "app.js": app, "index.html": html };
}
if (process.argv[1]?.endsWith("stamp.mjs")) for (const [n, s] of Object.entries(stamped())) writeFileSync(file(n), s);
