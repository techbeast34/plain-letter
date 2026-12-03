// Run the rules on real, public notice templates and print one line per page, for a human to judge.
// Example (CMS Medicaid model notices, public domain):
//   1. Download https://www.medicaid.gov/state-resource-center/mac-learning-collaboratives/downloads/model-notices.pdf
//   2. pdftotext -layout model-notices.pdf model-notices.txt
//   3. node test/real/check.mjs model-notices.txt
// Templates write the year as "20XX"; it is replaced with a real year so dates can be read.
import { readFileSync } from "node:fs";
import { analyze } from "../../src/extract.js";
import { ymd } from "../../src/dates.js";

const pages = readFileSync(process.argv[2], "utf8").replace(/20XX/g, "2027").split("\f");
pages.forEach((p, i) => {
  if (p.trim().length < 200) return;
  const f = analyze(p, ymd(2026, 10, 1));
  console.log(`p${i + 1}`, f.kind.id, `date=${f.letterDate?.text ?? "-"}`,
    `deadlines=${f.deadlines.map((d) => (d.key ?? "?") + (d.loss ? "!" : "")).join(",")}`,
    `events=${f.events.map((e) => e.key).join(",")}`,
    `actions=${f.actions.map((a) => a.ids.join("+")).join(",")}`,
    `phones=${f.phones.map((x) => x.number + (x.tty ? "(TTY)" : "")).join(",")}`, `scam=${f.scam.level}`);
});
