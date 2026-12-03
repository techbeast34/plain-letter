// Browser checks: examples render, the photo reader works under the privacy policy, outside requests are
// blocked, it works offline, and axe finds no accessibility problems (light and dark).
// Usage: serve the repo root (python3 -m http.server 8765), then in test/browser:
//   npm install && CHROME=/path/to/chrome node check.mjs [http://127.0.0.1:8765/]
import puppeteer from "puppeteer-core";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const base = process.argv[2] || "http://127.0.0.1:8765/";
const axe = readFileSync(new URL("./node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const photo = fileURLToPath(new URL("../ocr/medicaid-renewal.png", import.meta.url));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? ": " + extra : ""}`); if (!ok) failed++; };

const b = await puppeteer.launch({ executablePath: process.env.CHROME, args: ["--no-sandbox"] });
const p = await b.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const hosts = new Set();
p.on("request", (r) => { const h = new URL(r.url()).host; if (h) hosts.add(h); });
const open = async (hash) => {
  await p.goto(`${base}?t=${Date.now()}${hash}`, { waitUntil: "networkidle0" });
  if (hash) await p.waitForSelector(".card.short", { timeout: 15000 });
};

for (const ex of ["medicaid-renewal", "es-medicaid-renovacion", "toll-smish", "eviction"]) {
  await open(`#example=${ex}`);
  const s = await p.$eval(".card.short", (e) => e.textContent);
  check(`example ${ex} renders`, s.length > 20, s.slice(8, 80));
}

await open("");
await (await p.$("#photo")).uploadFile(photo);
await p.waitForFunction(() => /Done|Listo|Sorry|Lo siento/.test(document.getElementById("ocr-status").textContent), { timeout: 120000 });
check("photo reading", (await p.$eval("#text", (e) => e.value)).includes("Medicaid"));
check("outside requests blocked", await p.evaluate(() => fetch("https://example.com/?leak=1").then(() => false).catch(() => true)));
check("only expected hosts contacted", [...hosts].every((h) => h === new URL(base).host || h === "cdn.jsdelivr.net"), [...hosts].join(", "));

await p.reload({ waitUntil: "networkidle0" });
await p.setOfflineMode(true);
await p.goto(`${base}#example`, { waitUntil: "load" });
await p.reload({ waitUntil: "load" });
check("works offline", await p.waitForSelector(".card.short", { timeout: 15000 }).then(() => true, () => false));
await p.setOfflineMode(false);

const a = await b.newPage();
await a.setBypassCSP(true); // only so the audit script can be injected
for (const scheme of ["light", "dark"]) for (const ex of ["medicaid-renewal", "toll-smish"]) {
  await a.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await a.goto(`${base}?t=${Date.now()}#example=${ex}`, { waitUntil: "networkidle0" });
  await a.waitForSelector(".card.short");
  await a.addScriptTag({ content: axe });
  const v = await a.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] })).violations.map((x) => x.id));
  check(`accessibility ${scheme} ${ex}`, v.length === 0, v.join(", "));
}
check("no page errors", errors.length === 0, errors.join(" | "));
await b.close();
process.exit(failed ? 1 : 0);
