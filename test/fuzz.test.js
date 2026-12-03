// Messy input (bad scans, random pastes) must never crash, and every "Show me where" must point inside the text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { analyze } from "../src/extract.js";
import { findTerms } from "../src/glossary.js";
import { ymd } from "../src/dates.js";

const dir = new URL("./letters/", import.meta.url);
const corpus = readdirSync(dir).map((n) => readFileSync(new URL(n, dir), "utf8"));
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rand() * a.length)];
const NOISE = ["", "\n", "\n\n", " ", ".", "$", "1/", "/2027", "(", ")", "within", "days", "of the date of this notice", "é", "ñ", "•", "\t", "Call", "TTY", "1-800-", "http://", ".xyz", "31 de diciembre de", "February 30, 2027", "0/0/0000"];

function mutate(t) {
  let s = t;
  for (let i = 0; i < 1 + Math.floor(rand() * 8); i++) {
    const at = Math.floor(rand() * (s.length + 1));
    const op = rand();
    if (op < 0.4) s = s.slice(0, at) + pick(NOISE) + s.slice(at);
    else if (op < 0.7) s = s.slice(0, at) + s.slice(at + Math.floor(rand() * 20));
    else s = s.slice(0, at) + s.slice(at).replace(/\s/, "\n");
  }
  return s;
}

function checkSpans(t, f) {
  const spans = [f.letterDate, ...f.deadlines.flatMap((d) => [d.src, d.sentence]), ...f.events.flatMap((e) => [e.src, e.sentence]),
    ...f.actions.flatMap((a) => [a.src, a.sentence]), ...f.phones.map((p) => p.src), ...f.amounts.map((a) => a.src),
    ...f.ids.map((i) => i.src), ...f.scam.flags.map((x) => x.src), ...findTerms(t).map((x) => x.src)].filter(Boolean);
  for (const s of spans) assert.ok(s.start >= 0 && s.end <= t.length && s.start <= s.end, `bad span ${JSON.stringify(s)}`);
}

test("3000 mutated letters: no crash, all spans valid", () => {
  for (let i = 0; i < 3000; i++) {
    const t = mutate(pick(corpus));
    let f;
    assert.doesNotThrow(() => { f = analyze(t, ymd(2026, 10, 20)); }, t.slice(0, 200));
    checkSpans(t, f);
  }
});

test("edge inputs", () => {
  for (const t of ["", " ", "\n\n\n", ".".repeat(5000), "a".repeat(100000), "$".repeat(1000), "1/1/1".repeat(500)]) {
    const f = analyze(t, ymd(2026, 10, 20));
    checkSpans(t, f);
  }
});

test("large input stays fast", () => {
  const big = corpus.join("\n\n").repeat(40); // ~100 KB, like a long PDF
  const t0 = performance.now();
  analyze(big, ymd(2026, 10, 20));
  assert.ok(performance.now() - t0 < 2000, "under 2 s");
});
