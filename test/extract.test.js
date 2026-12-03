import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyze, sentences } from "../src/extract.js";
import { findDates, findRelative, addBusinessDays, toKey, ymd } from "../src/dates.js";

const letter = (n) => readFileSync(new URL(`./letters/${n}.txt`, import.meta.url), "utf8");
const today = ymd(2026, 10, 20); // Nov 20, 2026

test("dates in many formats", () => {
  const d = findDates("Due January 5, 2027 or 1/6/27 or 2027-01-07 or 8 Jan 2027, not 13/45/2027.");
  assert.deepEqual(d.map((x) => toKey(x.date)), ["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
});

test("relative deadlines", () => {
  const r = findRelative("Send it within ten (10) days of the date of this notice. Appeal within 30 days after you receive this letter.");
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].n, r[0].from], [10, "notice"]);
  assert.deepEqual([r[1].n, r[1].from], [30, "receipt"]);
});

test("business days skip weekends", () => {
  assert.equal(toKey(addBusinessDays(ymd(2026, 11, 4), 3)), "2026-12-09"); // Fri Dec 4 + 3 -> Wed Dec 9
});

test("sentence offsets point into the text", () => {
  const t = "One. Two two!\nThree?";
  for (const s of sentences(t)) assert.equal(t.slice(s.start, s.end), s.text);
});

test("Medicaid renewal", () => {
  const t = letter("medicaid-renewal");
  const f = analyze(t, today);
  assert.equal(f.kind.id, "health-renewal");
  assert.equal(toKey(f.letterDate.date), "2026-11-03");
  assert.equal(f.deadlines[0].key, "2026-12-03");
  assert.equal(f.deadlines[0].daysLeft, 13);
  assert.ok(f.deadlines.some((d) => d.key === "2026-12-31" && d.loss), "coverage end date flagged as a loss");
  assert.ok(f.deadlines.some((d) => d.key === "2027-02-01" && d.relative), "90-day hearing window computed from notice date");
  assert.ok(f.actions.some((a) => a.id === "return-form"));
  assert.ok(f.actions.some((a) => a.id === "appeal"));
  assert.deepEqual(f.phones.map((p) => p.number), ["(800) 555-0142"], "fax number excluded");
  assert.equal(f.ids[0].masked, "••••••2201");
  assert.equal(f.scam.level, "none");
  // Every source offset is real.
  for (const d of f.deadlines) assert.ok(t.slice(d.sentence.start, d.sentence.end).length > 0);
});

test("toll smishing text is flagged", () => {
  const f = analyze(letter("toll-smish"), today);
  assert.equal(f.kind.id, "toll-dmv");
  assert.equal(f.scam.level, "high");
  const ids = f.scam.flags.map((x) => x.id);
  assert.ok(ids.includes("lookalike"));
  assert.ok(ids.includes("urgent"));
  assert.ok(ids.includes("reply-code"));
});

test("utility shut-off", () => {
  const f = analyze(letter("utility-shutoff"), today);
  assert.equal(f.kind.id, "utility");
  assert.equal(toKey(f.letterDate.date), "2026-10-28");
  assert.equal(f.deadlines[0].key, "2026-11-12");
  assert.equal(f.deadlines[0].daysLeft, -8, "already passed");
  assert.ok(f.amounts.some((a) => a.amount === "$412.37"));
  assert.ok(f.actions.some((a) => a.id === "pay"));
  assert.equal(f.scam.level, "none");
});

test("SNAP interview + relative deadline", () => {
  const f = analyze(letter("snap-interview"), ymd(2027, 0, 9));
  assert.equal(f.kind.id, "food");
  assert.equal(f.events[0].key, "2027-01-21");
  assert.equal(f.deadlines[0].key, "2027-01-18", "10 days from Jan 8");
  assert.ok(f.deadlines.some((d) => d.estimate && d.relative.from === "receipt"));
  assert.ok(f.notes.some((n) => n.id === "receipt"));
  assert.ok(f.phones.some((p) => p.number === "(555) 301-7788"));
});

test("splitter keeps money, links and a.m. together; wraps long lines", () => {
  const t = "Pay $50.00 at https://x.example.com/pay now. Call 8 a.m. to 5 p.m. Monday.\nDate: Jan 2, 2027\nThis is a long line of a letter that was wrapped by the scanner in the\nmiddle of the sentence.";
  const s = sentences(t).map((x) => x.text);
  assert.deepEqual(s, [
    "Pay $50.00 at https://x.example.com/pay now.",
    "Call 8 a.m. to 5 p.m. Monday.",
    "Date: Jan 2, 2027",
    "This is a long line of a letter that was wrapped by the scanner in the\nmiddle of the sentence.",
  ]);
});

test("pay stubs is not a payment; actions grouped by sentence", () => {
  const f = analyze(letter("medicaid-renewal"), today);
  assert.ok(!f.actions.some((a) => a.ids.includes("pay")));
  const form = f.actions.find((a) => a.ids.includes("return-form"));
  assert.ok(form.ids.includes("send-docs"));
});

test("relative deadline survives a line break (photos wrap lines)", () => {
  const r = findRelative("ask for a fair hearing within 90 days of the date of\nthis notice.");
  assert.equal(r[0].from, "notice");
});

const at = (y, m, d) => ymd(y, m - 1, d);

test("eviction: rent period isn't a deadline; 3 days after service is urgent", () => {
  const f = analyze(letter("eviction"), at(2027, 3, 3));
  assert.equal(f.kind.id, "housing");
  assert.ok(!f.deadlines.some((d) => d.key === "2027-03-01" || d.key === "2027-03-31"));
  assert.equal(f.deadlines[0].relative.from, "service");
  assert.ok(f.notes.some((n) => n.id === "service"));
  assert.ok(f.notes.some((n) => n.id === "short"));
  assert.ok(f.actions.some((a) => a.ids.includes("move-out")));
});

test("IRS CP2000: one deadline, one amount, SSN masked", () => {
  const f = analyze(letter("irs-cp2000"), at(2027, 4, 20));
  assert.equal(f.kind.id, "tax");
  assert.deepEqual(f.deadlines.map((d) => d.key), ["2027-05-14"]);
  assert.deepEqual(f.amounts.map((a) => a.amount), ["$1,842.00"]);
  assert.equal(f.ids[0].masked.slice(-4), "1234");
});

test("debt collector: 'as of' date ignored, dispute offered", () => {
  const f = analyze(letter("debt-validation"), at(2027, 6, 5));
  assert.equal(f.kind.id, "debt");
  assert.deepEqual(f.deadlines.map((d) => d.key), ["2027-07-06"]);
  assert.ok(f.actions.some((a) => a.ids.includes("dispute")));
});

test("Spanish Medicaid renewal", () => {
  const f = analyze(letter("es-medicaid-renovacion"), today);
  assert.equal(f.lang, "es");
  assert.equal(f.kind.id, "health-renewal");
  assert.equal(toKey(f.letterDate.date), "2026-11-03");
  assert.deepEqual(f.deadlines.map((d) => d.key), ["2026-12-03", "2026-12-31", "2027-02-01"]);
  assert.ok(f.deadlines[1].loss);
  const ids = f.actions.flatMap((a) => a.ids);
  for (const id of ["return-form", "send-docs", "call", "appeal"]) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes("pay"), "talones de pago is not a payment");
  assert.equal(f.scam.level, "none");
});

test("Spanish toll scam text", () => {
  const f = analyze(letter("es-peaje-estafa"), today);
  assert.equal(f.lang, "es");
  assert.equal(f.kind.id, "toll-dmv");
  assert.equal(f.scam.level, "high");
  for (const id of ["urgent", "reply-code", "lookalike"]) assert.ok(f.scam.flags.some((x) => x.id === id), id);
});

// Patterns seen in CMS model notices (medicaid.gov), December 2026 check.
test("template placeholders aren't phone numbers; TTY lines marked; no duplicates", () => {
  const f = analyze("Call us at 1-800-XXX-XXXX (TTY: 1-800-XXX-XXXX). Call 1-800-318-2596 (TTY: 1-855-889-4325). Call 1-800-318-2596 again. Or 1-800-FLOWERS.", today);
  assert.deepEqual(f.phones.map((p) => [p.number, p.tty]), [["(800) 318-2596", false], ["(855) 889-4325", true], ["1-800-FLOWERS", false]]);
});

test("'pay' alone isn't a bill; 'pay your bill' and 'you owe' are", () => {
  const ids = (t) => analyze(t, today).actions.flatMap((a) => a.ids);
  assert.ok(!ids("Medicaid may pay for care you got in the last 3 months.").includes("pay"));
  assert.ok(!ids("Send your last 30 days of pay stubs.").includes("pay"));
  assert.ok(ids("Please pay your bill online.").includes("pay"));
  assert.ok(ids("You owe $42.00.").includes("pay"));
});

test("letter date: labelled vs guessed", () => {
  assert.ok(!analyze(letter("medicaid-renewal"), today).letterDate.guessed);
  const f = analyze("Columbia Water\nMay 2, 2027\n\nPlease send proof within 10 days of the date of this notice.", today);
  assert.ok(f.letterDate.guessed);
  assert.equal(f.deadlines[0].key, "2027-05-12");
});

// Patterns from the USDA FNS SNAP model notices (fns.usda.gov model notice toolkit), December 2026 check.
test("labelled date line takes meaning from the line above; own phone number skipped", () => {
  const t = "Notice Date: September 11, 2020\nWe have scheduled an interview for you:\n        Date:                        Monday, September 21, 2020\n        Time: 9:30 a.m.\n        Phone number on file: 333-333-3333\nIf the time will not work, call us at 1-800-123-4567.";
  const f = analyze(t, ymd(2020, 8, 12));
  assert.deepEqual(f.events.map((e) => e.key), ["2020-09-21"]);
  assert.deepEqual(f.phones.map((p) => p.number), ["(800) 123-4567"]);
});

test("'ending your benefits as of' is a loss date, 'owed as of' is not", () => {
  const f = analyze("Notice Date: July 15, 2020\nWe are ending your SNAP\nbenefits as of August 1,\n2020.", ymd(2020, 6, 16));
  assert.equal(f.deadlines[0]?.key, "2020-08-01");
  assert.ok(f.deadlines[0].loss);
  assert.deepEqual(analyze(letter("debt-validation"), ymd(2027, 5, 5)).deadlines.map((d) => d.key), ["2027-07-06"]);
});

test("a date alone on its line under a 'Date:' label", () => {
  const f = analyze("Notice Date: September 11, 2020\nWe have scheduled an interview for you:\nDate:\n\nMonday, September 21, 2020\nTime: 9:30 a.m.", ymd(2020, 8, 12));
  assert.deepEqual(f.events.map((e) => e.key), ["2020-09-21"]);
});

// Found by the GPU heater loop (model-written letters), 2026-12-03.
test("'scheduled to be disconnected on X unless paid by Y': Y is the deadline, X the loss date", () => {
  const f = analyze("Your utility service is scheduled to be disconnected on December 1, 2026, unless payment is received by November 18, 2026.", ymd(2026, 10, 10));
  assert.deepEqual(f.events, []);
  assert.deepEqual(f.deadlines.map((d) => [d.key, d.loss]), [["2026-11-18", false], ["2026-12-01", true]]);
});

test("jury summons: appear on X is an event, notify by Y is a deadline", () => {
  const f = analyze("You are hereby summoned to appear in court on January 18, 2027, at 10:00 a.m. for jury duty. If you cannot serve, you must notify the court in writing by January 10, 2027.", ymd(2026, 11, 1));
  assert.deepEqual(f.events.map((e) => e.key), ["2027-01-18"]);
  assert.deepEqual(f.deadlines.map((d) => d.key), ["2027-01-10"]);
});
