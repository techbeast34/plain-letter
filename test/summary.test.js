import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze } from "../src/extract.js";
import { ymd } from "../src/dates.js";
import { T, prettyIn } from "../src/i18n.js";
import { summary } from "../src/summary.js";

const letter = (n) => readFileSync(new URL(`./letters/${n}.txt`, import.meta.url), "utf8");
const sum = (name, today, lang = "en") => {
  const L = T[lang];
  const when = (d) => (d < 0 ? L.ago(-d) : d === 0 ? L.today : d === 1 ? L.tomorrow : L.inDays(d));
  return summary(analyze(letter(name), today), L, (d) => prettyIn(lang, d), when).join(" ");
};

test("Medicaid: action, date and what is lost", () => {
  const s = sum("medicaid-renewal", ymd(2026, 10, 20));
  assert.match(s, /^Fill out and sign the form by Thursday, December 3, 2026 \(in 13 days\)\./);
  assert.match(s, /ends or stops on Thursday, December 31, 2026/);
  assert.match(s, /Call \(800\) 555-0142/);
});

test("eviction: never says 'no deadline' when one is counted from service", () => {
  const s = sum("eviction", ymd(2027, 2, 3));
  assert.doesNotMatch(s, /didn't find a deadline/);
  assert.match(s, /3 days from the day this notice was given to you/);
  assert.match(s, /211/);
});

test("passed deadline says so", () => {
  assert.match(sum("utility-shutoff", ymd(2026, 10, 20)), /already passed/);
});

test("scam: only the warning", () => {
  assert.equal(sum("toll-smish", ymd(2026, 10, 20)), T.en.sumScam);
});

test("Spanish summary", () => {
  assert.match(sum("es-medicaid-renovacion", ymd(2026, 10, 20), "es"), /^Llene y firme el formulario antes del jueves 3 de diciembre de 2026 \(en 13 días\)\./);
});
