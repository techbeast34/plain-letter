// The page. User text is only ever inserted with textContent, never as HTML.
import { analyze } from "./extract.js";
import { ymd } from "./dates.js";
import { ics } from "./ics.js";
import { T, prettyIn } from "./i18n.js";
import { summary } from "./summary.js";
import { findTerms } from "./glossary.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};

let current = "";
let facts = null;
let chosenLang = null; // set when the person picks a language; otherwise follow the letter, then the browser
const browserLang = (navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en";
const lang = () => chosenLang || facts?.lang || browserLang;
const t = () => T[lang()];

function applyStatic() {
  const L = t();
  document.documentElement.lang = lang();
  for (const n of document.querySelectorAll("[data-t]")) n.textContent = L[n.dataset.t];
  for (const n of document.querySelectorAll("[data-t-placeholder]")) n.placeholder = L[n.dataset.tPlaceholder];
  document.title = L.title;
  // Link to the sibling tool. The text is our own constant; it is still built as elements, never as HTML.
  const sib = document.querySelector("[data-sibling]");
  const m = sib && /^(.*?)<a href="(https:\/\/[^"]+)">([^<]+)<\/a>(.*)$/.exec(L.sibling || "");
  if (m) { sib.textContent = ""; sib.append(m[1], el("a", { href: m[2] }, m[3]), m[4]); }
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang()));
}

function todayYmd() {
  const d = new Date();
  return ymd(d.getFullYear(), d.getMonth(), d.getDate());
}
function when(days) {
  const L = t();
  if (days == null) return "";
  if (days < 0) return L.ago(-days);
  if (days === 0) return L.today;
  if (days === 1) return L.tomorrow;
  return L.inDays(days);
}
const pretty = (d) => prettyIn(lang(), d);

// Show the letter with one span highlighted, and scroll to it.
function showLetter(src) {
  const box = $("letter");
  box.textContent = "";
  if (!src) { box.append(current); return; }
  box.append(current.slice(0, src.start), el("mark", { id: "hit" }, current.slice(src.start, src.end)), current.slice(src.end));
  $("letter-box").open = true;
  const hit = $("hit");
  hit.scrollIntoView({ behavior: "smooth", block: "center" });
  hit.classList.add("flash");
}
const showMe = (src) => el("button", { class: "link show", onclick: () => showLetter(src) }, t().showMe);

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const calButton = (date, key, title, details) => el("button", { class: "link", onclick: () => download(`${key}.ics`, ics({ date, title, details }), "text/calendar") }, t().addCal);

function card(cls, title, ...body) {
  return el("article", { class: `card ${cls}` }, el("h3", {}, title), ...body);
}

// Read the explanation aloud with the device's own voice (nothing is sent anywhere).
function readAloud(btn) {
  const L = t();
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); btn.textContent = L.readAloud; return; }
  const parts = [];
  for (const c of document.querySelectorAll("#cards .card")) {
    for (const n of c.querySelectorAll(":scope > h3, :scope > p, li")) {
      const clone = n.cloneNode(true);
      for (const x of clone.querySelectorAll("button, .quote, .row")) x.remove();
      parts.push(clone.textContent.trim());
    }
  }
  const u = new SpeechSynthesisUtterance(parts.join(". ").replace(/\.\s*\./g, ".").replace(/[“”"]/g, ""));
  u.lang = L.voice;
  // Only voices that run on the device: some browsers offer online voices that send the text to a server.
  const local = speechSynthesis.getVoices().filter((v) => v.localService);
  const voice = local.find((v) => v.lang === L.voice) || local.find((v) => v.lang.startsWith(L.voice.slice(0, 2)));
  if (!voice) { btn.textContent = L.noVoice; btn.disabled = true; return; }
  u.voice = voice;
  u.rate = 0.9;
  u.onend = () => { btn.textContent = L.readAloud; };
  btn.textContent = L.stopReading;
  speechSynthesis.speak(u);
}

function render() {
  const f = facts;
  const L = t();
  const [kindName, kindPlain] = L.kinds[f.kind.id] || L.kinds.unknown;
  const cards = $("cards");
  cards.textContent = "";
  if ("speechSynthesis" in window) speechSynthesis.cancel();

  const sum = summary(f, L, pretty, when);
  cards.append(el("article", { class: `card short ${f.scam.level === "high" ? "danger" : ""}` },
    el("h3", {}, L.inShort), sum.map((x) => el("p", { class: "big" }, x)),
    "speechSynthesis" in window ? el("button", { class: "button secondary", onclick: (e) => readAloud(e.currentTarget) }, L.readAloud) : null));

  // Scam warning first when present: it changes how to read everything else.
  if (f.scam.level !== "none") {
    cards.append(card(f.scam.level === "high" ? "danger" : "warn", f.scam.level === "high" ? L.scamHigh : L.scamSome,
      el("p", {}, f.scam.level === "high" ? L.scamHighBody : L.scamSomeBody),
      el("ul", {}, f.scam.flags.map((x) => {
        const say = L.scam[x.id];
        return el("li", {}, typeof say === "function" ? say(x) : say, " ", showMe(x.src));
      }))));
  }

  cards.append(card("what", L.what,
    el("p", { class: "big" }, kindName),
    kindPlain ? el("p", {}, kindPlain) : null,
    f.letterDate ? el("p", {}, L.letterDate(pretty(f.letterDate.date)), " ", showMe(f.letterDate)) : null));

  const items = [];
  for (const d of f.deadlines.filter((x) => x.date)) {
    const late = d.daysLeft != null && d.daysLeft < 0;
    items.push(el("li", { class: late ? "late" : d.loss ? "loss" : "" },
      el("strong", {}, pretty(d.date)), d.daysLeft != null ? ` (${when(d.daysLeft)})` : "",
      el("div", { class: "quote", lang: f.lang }, `“${d.text}”`),
      d.relative ? el("div", { class: "calc" }, L.worked(d.relative.n, d.relative.business, pretty(f.letterDate.date), f.letterDate.guessed)) : null,
      el("div", { class: "row" }, showMe(d.sentence), calButton(d.date, `deadline-${d.key}`, `${L.calDeadline}: ${kindName}`, d.text))));
  }
  for (const e of f.events) {
    items.push(el("li", { class: "event" }, el("strong", {}, `${pretty(e.date)}: ${L.appt}`), e.daysLeft != null ? ` (${when(e.daysLeft)})` : "",
      el("div", { class: "quote", lang: f.lang }, `“${e.text}”`),
      el("div", { class: "row" }, showMe(e.sentence), calButton(e.date, `appointment-${e.key}`, `${L.calAppt}: ${kindName}`, e.text))));
  }
  for (const d of f.deadlines.filter((x) => !x.date)) {
    items.push(el("li", {}, el("strong", { lang: f.lang }, d.relative.text), el("div", { class: "quote", lang: f.lang }, `“${d.text}”`), showMe(d.sentence)));
  }
  cards.append(items.length
    ? card("dates", L.dates, el("ul", { class: "dates" }, items), f.notes.map((n) => el("p", { class: "note" }, L.notes[n.id](n))))
    : card("dates", L.dates, el("p", {}, L.noDates)));

  if (f.actions.length) {
    cards.append(card("todo", L.todo, el("ul", {}, f.actions.map((a) =>
      el("li", {}, el("strong", {}, a.ids.map((id, i) => { const s = L.actions[id]; return i ? "; " + s.charAt(0).toLowerCase() + s.slice(1) : s; }).join("")),
        el("div", { class: "quote", lang: f.lang }, `“${a.text}”`), showMe(a.sentence))))));
  }

  const terms = findTerms(current);
  if (terms.length) {
    cards.append(card("words", L.words, el("dl", {}, terms.map((w) => [
      el("dt", { lang: f.lang }, w.word, " ", showMe(w.src)), el("dd", {}, w[lang()])]))));
  }

  if (f.phones.length || f.ids.length) {
    const id = f.ids[0] ? { label: f.ids[0].label.toLowerCase(), last4: f.ids[0].masked.slice(-4) } : null;
    const script = f.scam.level === "none" && f.phones.length
      ? [el("p", { class: "say-label" }, L.callSay), el("p", { class: "say" }, L.callScript(kindName.replace(/\s*\(.*\)/, "").replace(/^./, (c) => c.toLowerCase()), f.letterDate ? pretty(f.letterDate.date) : "", id)), el("p", { class: "note" }, L.callTip)]
      : null;
    cards.append(card("who", L.who,
      f.phones.length ? el("ul", {}, f.phones.map((p) => el("li", {}, el("a", { href: `tel:${p.number.replace(/[^\d+]/g, "")}` }, p.number), p.tty ? L.ttyLine : p.ttyAvailable ? L.tty : "", " ", showMe(p.src)))) : null,
      f.scam.level !== "none" && f.phones.length ? el("p", { class: "note" }, L.dontUse) : null,
      f.ids.length ? el("p", {}, L.haveReady, f.ids.map((i, n) => [n ? ", " : "", `${i.label} ${L.ending} ${i.masked.slice(-4)}`])) : null,
      script));
  }
  if (f.amounts.length) {
    cards.append(card("money", L.money, el("ul", {}, f.amounts.map((a) => el("li", {}, el("strong", {}, a.amount), " ", showMe(a.src))))));
  }

  $("result").hidden = false;
  showLetter(null);
}

function run() {
  current = $("text").value;
  if (!current.trim()) { $("text").focus(); return; }
  facts = analyze(current, todayYmd());
  applyStatic();
  render();
  $("result").scrollIntoView({ behavior: "smooth" });
}

for (const b of document.querySelectorAll("[data-lang]")) {
  b.addEventListener("click", () => {
    chosenLang = b.dataset.lang;
    applyStatic();
    if (facts) render();
  });
}

$("go").addEventListener("click", run);
async function loadExample(name) {
  $("text").value = await (await fetch(`test/letters/${name}.txt`)).text();
  run();
}
$("example").addEventListener("click", () => loadExample(lang() === "es" ? "es-medicaid-renovacion" : "medicaid-renewal"));

$("photo").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const status = $("ocr-status");
  status.hidden = false;
  try {
    const { readFile } = await import("./ocr.js");
    const text = await readFile(file, (msg) => { status.textContent = msg; }, lang(), t());
    $("text").value = text;
    status.textContent = t().ocrDone;
  } catch (e) {
    status.textContent = t().ocrFail(e.message);
  }
});

applyStatic();

// Open the page with #example (or #example=NAME) to see a sample letter explained.
const ex = location.hash.match(/^#example(?:=([a-z-]+))?$/);
if (ex) loadExample(ex[1] || "medicaid-renewal");

if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
