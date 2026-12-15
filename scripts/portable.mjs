// SPDX-License-Identifier: GPL-3.0-only
// Build the standalone edition from the same reviewed sources. No remote assets.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Script } from "node:vm";
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const flatten = (path) =>
  read(path)
    .replace(/^import \{[^}]*\} from "[^"]+";/gm, "")
    .replace(/^export \{[^}]*\};/gm, "")
    .replace(/^export /gm, "");
const src = flatten("core.mjs");
const worker = src + "\n" + flatten("analyze.js");
const inline = (code) =>
  "URL.createObjectURL(new Blob([" +
  JSON.stringify(code) +
  '],{type:"text/javascript"}))';
const app = flatten("app.js")
  .replace('"./input.js"', () =>
    JSON.stringify(
      "data:text/javascript;base64," +
        Buffer.from(read("input.js")).toString("base64"),
    ),
  )
  // Self-contained worker has no imports. Classic mode also works under file://.
  .replace('"./analyze.js", { type: "module" }', () => inline(worker));
const js = ['(()=>{"use strict";', src, flatten("view.js"), app, "})();"].join(
  "\n",
);
new Script(js);
new Script(worker);
const style = read("style.css").replace(
  "afterglow.svg",
  "data:image/svg+xml;base64," +
    Buffer.from(read("afterglow.svg")).toString("base64"),
);
const hash = (s) =>
  "'sha256-" + createHash("sha256").update(s).digest("base64") + "'";
const csp = [
  "default-src 'none'",
  "img-src data:",
  "media-src blob:",
  "worker-src blob:",
  "script-src data: " + hash(js),
  "style-src " + hash(style),
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
let html = read("index.html")
  .replace(/default-src [^"]+/, csp)
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + style + "</style>")
  .replace(
    /<script type="module"[^>]*><\/script>/,
    () => "<script>" + js + "</script>",
  )
  .replace("</html>", () => "<!--\n" + read("LICENSE") + "\n-->\n</html>");
if (
  html.includes('src="app.js"') ||
  html.includes('href="style.css"') ||
  html.includes('"./input.js"') ||
  html.includes('"./analyze.js"')
)
  throw Error("Unbundled reference");
writeFileSync("release/Guitar-Tabifier.html", html);
