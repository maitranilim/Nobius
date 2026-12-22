// node world/pack.mjs path/to/three-package/ Nobius-Neon-Divide.html
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Script } from "node:vm";
import assert from "node:assert/strict";

const [, , vendor, output] = process.argv;
if (!vendor || !output) throw Error("Provide the Three.js package directory and output HTML path.");
const read = path => readFileSync(path, "utf8");
const base = read(new URL("index.html", import.meta.url));
const runtime = read(join(vendor,"build","three.min.js"));
const license = read(join(vendor,"LICENSE"));
const integrity = /integrity="sha384-([^"]+)"/.exec(base)[1];
assert.equal(createHash("sha384").update(runtime).digest("base64"),integrity,
  "Three.js must match the pinned runtime in index.html.");
const inline = code => {
  assert(!/<\/script/i.test(code));
  new Script(code);
  return "<script>\n" + code + "\n</script>";
};
const html = base
  .replace('<script>\n      "use strict";', '<script data-standalone>\n      "use strict";')
  .replace(/<script\s+src="https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^>]+><\/script>/,
    () => inline("/*\n"+license+"\n*/\n"+runtime))
  .replace(/<script src="\.\/([\w-]+\.js)"><\/script>/g,
    (_,name) => inline(read(new URL(name, import.meta.url))));
assert(!/<script[^>]*\bsrc=/.test(html));
assert(html.includes(runtime));
new Script(html.split("<script data-standalone>")[1].split("</script>")[0]);
writeFileSync(output, html, {flag:"wx"});

