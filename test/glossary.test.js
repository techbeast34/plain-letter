import { test } from "node:test";
import assert from "node:assert/strict";
import { findTerms, TERMS } from "../src/glossary.js";

test("finds jargon in order, with offsets", () => {
  const t = "You can ask for a fair hearing. Your redetermination is due. TTY 711.";
  const f = findTerms(t);
  assert.deepEqual(f.map((x) => x.id), ["fair-hearing", "renewal", "tty"]);
  for (const x of f) assert.equal(t.slice(x.src.start, x.src.end), x.word);
});

test("Spanish terms", () => {
  assert.deepEqual(findTerms("Tiene derecho a una audiencia imparcial. Sobrepago.").map((x) => x.id), ["fair-hearing", "overpayment"]);
});

test("every term has both languages", () => {
  for (const t of TERMS) assert.ok(t.en && t.es, t.id);
});
