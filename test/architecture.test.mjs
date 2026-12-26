import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { stamped } from "../scripts/stamp.mjs";

const SRC = new URL("../docs/src/", import.meta.url);
const LAYERS = ["domain", "application", "adapters", "platform"];                    // innermost first
test("dependencies only point inwards", () => {
  for (const [depth, layer] of LAYERS.entries()) for (const file of readdirSync(new URL(`${layer}/`, SRC))) {
    const text = readFileSync(new URL(`${layer}/${file}`, SRC), "utf8");
    for (const [, imported] of text.matchAll(/from "\.\.\/(\w+)\//g)) assert.ok(LAYERS.indexOf(imported) <= depth, `${layer}/${file} imports ${imported}`);
    if (depth < 2) assert.doesNotMatch(text, /\b(document|window|navigator|localStorage|fetch)\b[.(]/, `${layer}/${file} touches the browser`);
  }
});
test("links carry current hashes (npm run stamp)", () => {
  for (const [name, text] of Object.entries(stamped())) assert.equal(readFileSync(new URL(`../docs/${name}`, import.meta.url), "utf8"), text, name);
});
test("the name is Yenne everywhere", () => {
  const root = new URL("../", import.meta.url), wrong = new RegExp("yenn" + "a", "i");
  const folders = ["", "docs/", "docs/src/", "pipeline/", "scripts/", "data/"];
  for (const folder of folders) for (const file of readdirSync(new URL(folder, root), { withFileTypes: true })) {
    assert.doesNotMatch(file.name, wrong);
    if (file.isFile() && /\.(html|js|mjs|css|md|json|py|webmanifest)$/.test(file.name)) assert.doesNotMatch(readFileSync(new URL(folder + file.name, root), "utf8"), wrong, folder + file.name);
  }
});
