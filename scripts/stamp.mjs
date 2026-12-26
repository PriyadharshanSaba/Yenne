// Puts a content hash on every css and js link, so a browser can never pair a new page with an old file,
// and tells the service worker which files make up the app.
// Run `npm run stamp` after editing anything in docs/. `npm test` fails if it was forgotten.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { posix } from "node:path";
import { pathToFileURL } from "node:url";

const DOCS = new URL("../docs/", import.meta.url);
const read = name => readFileSync(new URL(name, DOCS), "utf8");
const hash = text => createHash("sha256").update(text).digest("hex").slice(0, 8);
const IMPORT = /(from ")(\.[^"?]+)(?:\?v=\w+)?(")/g;

/** Every generated file by name, with its links up to date. */
export function stamped() {
  const modules = {};
  const stampModule = name => modules[name] ??= read(name).replace(IMPORT, (_, before, path, after) => {
    const imported = posix.join(posix.dirname(name), path);
    return `${before}${path}?v=${hash(stampModule(imported))}${after}`;
  });
  const link = (page, name, text) => page.replace(new RegExp(`"${name.replace(".", "\\.")}(\\?v=\\w+)?"`), `"${name}?v=${hash(text)}"`);
  let html = link(read("index.html"), "app.js", stampModule("app.js"));
  html = link(html, "style.css", read("style.css"));
  // All modules at once instead of one import after another
  const preload = Object.keys(modules).filter(n => n !== "app.js").sort().map(n => `<link rel="modulepreload" href="${n}?v=${hash(modules[n])}">`).join("\n");
  html = html.replace(/<!--modules-->[\s\S]*<!--\/modules-->/, `<!--modules-->\n${preload}\n<!--/modules-->`);
  const files = ["./", "index.html", "style.css", ...Object.keys(modules).sort(), "icon.svg", "manifest.webmanifest", "data/countries.json", "data/borders.json", "data/dry.json", "data/stores/index.json"];
  const worker = read("sw.js").replace(/FILES = \[[\s\S]*?\]/, `FILES = ${JSON.stringify(files)}`);
  return { ...modules, "index.html": html, "sw.js": worker };
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) for (const [name, text] of Object.entries(stamped())) writeFileSync(new URL(name, DOCS), text);
