// The page. User text is only ever inserted with textContent, never as HTML.
import { analyze } from "./extract.js";
import { pretty, ymd } from "./dates.js";
import { ics } from "./ics.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};

let current = "";

function todayYmd() {
  const t = new Date();
  return ymd(t.getFullYear(), t.getMonth(), t.getDate());
}

function when(days) {
  if (days == null) return "";
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} ago (already passed)`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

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
const showMe = (src) => el("button", { class: "link show", onclick: () => showLetter(src) }, "Show me where");

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function card(cls, title, ...body) {
  return el("article", { class: `card ${cls}` }, el("h3", {}, title), ...body);
}

function render(f) {
  const cards = $("cards");
  cards.textContent = "";

  // Scam warning first when it's strong: it changes how to read everything else.
  if (f.scam.level !== "none") {
    cards.append(card(f.scam.level === "high" ? "danger" : "warn",
      f.scam.level === "high" ? "⚠️ This looks like a scam" : "⚠️ Be careful: some warning signs",
      el("p", {}, f.scam.level === "high"
        ? "Don't tap links, reply, or pay. If you're worried it's real, contact the office using a phone number or website you already know (not one in this message)."
        : "This might be real, but check it first. Contact the office using a number you already know, not one from this message."),
      el("ul", {}, f.scam.flags.map((x) => el("li", {}, x.say, " ", showMe(x.src))))));
  }

  cards.append(card("what", "What this is",
    el("p", { class: "big" }, f.kind.name),
    f.kind.plain ? el("p", {}, f.kind.plain) : null,
    f.letterDate ? el("p", {}, `Date on the letter: ${pretty(f.letterDate.date)}. `, showMe(f.letterDate)) : null));

  const dated = f.deadlines.filter((d) => d.date);
  if (dated.length || f.events.length || f.deadlines.length) {
    const items = [];
    for (const d of dated) {
      const late = d.daysLeft != null && d.daysLeft < 0;
      items.push(el("li", { class: late ? "late" : d.loss ? "loss" : "" },
        el("strong", {}, pretty(d.date)), d.daysLeft != null ? ` (${when(d.daysLeft)})` : "",
        el("div", { class: "quote" }, `“${d.text}”`),
        d.relative ? el("div", { class: "calc" }, `Worked out: ${d.relative.n} ${d.relative.business ? "business " : ""}days after the date on the letter.`) : null,
        el("div", { class: "row" }, showMe(d.sentence),
          el("button", { class: "link", onclick: () => download(`deadline-${d.key}.ics`, ics({ date: d.date, title: `Deadline: ${f.kind.name}`, details: d.text }), "text/calendar") }, "Add to my calendar"))));
    }
    for (const e of f.events) {
      items.push(el("li", { class: "event" }, el("strong", {}, `${pretty(e.date)}: appointment or hearing`), e.daysLeft != null ? ` (${when(e.daysLeft)})` : "",
        el("div", { class: "quote" }, `“${e.text}”`),
        el("div", { class: "row" }, showMe(e.sentence),
          el("button", { class: "link", onclick: () => download(`appointment-${e.key}.ics`, ics({ date: e.date, title: `Appointment: ${f.kind.name}`, details: e.text }), "text/calendar") }, "Add to my calendar"))));
    }
    const undated = f.deadlines.filter((d) => !d.date);
    for (const d of undated) items.push(el("li", {}, el("strong", {}, d.relative.text), el("div", { class: "quote" }, `“${d.text}”`), showMe(d.sentence)));
    cards.append(card("dates", "Important dates", el("ul", { class: "dates" }, items),
      f.notes.map((n) => el("p", { class: "note" }, n))));
  } else {
    cards.append(card("dates", "Important dates", el("p", {}, "I didn't find a deadline. Read the letter for words like \"by\", \"before\" or \"within\" to be sure.")));
  }

  if (f.actions.length) {
    cards.append(card("todo", "What they ask you to do",
      el("ul", {}, f.actions.map((a) => el("li", {}, el("strong", {}, a.label), el("div", { class: "quote" }, `“${a.text}”`), showMe(a.sentence))))));
  }

  const contact = [];
  for (const p of f.phones) contact.push(el("li", {}, el("a", { href: `tel:${p.number.replace(/[^\d+]/g, "")}` }, p.number), p.tty ? " (TTY available)" : "", " ", showMe(p.src)));
  if (contact.length || f.ids.length) {
    cards.append(card("who", "Who to contact",
      contact.length ? el("ul", {}, contact) : null,
      f.scam.level !== "none" ? el("p", { class: "note" }, "Because this message has warning signs, don't use these numbers. Use one you already know.") : null,
      f.ids.length ? el("p", {}, "Have these ready when you call: ", f.ids.map((i, n) => [n ? ", " : "", `${i.label} ending ${i.masked.slice(-4)}`])) : null));
  }
  if (f.amounts.length) {
    cards.append(card("money", "Money mentioned", el("ul", {}, f.amounts.map((a) => el("li", {}, el("strong", {}, a.amount), " ", showMe(a.src))))));
  }

  $("result").hidden = false;
  showLetter(null);
  $("result").scrollIntoView({ behavior: "smooth" });
}

function run() {
  current = $("text").value;
  if (!current.trim()) { $("text").focus(); return; }
  render(analyze(current, todayYmd()));
}

$("go").addEventListener("click", run);
$("example").addEventListener("click", async () => {
  $("text").value = await (await fetch("test/letters/medicaid-renewal.txt")).text();
  run();
});
$("photo").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const status = $("ocr-status");
  status.hidden = false;
  try {
    const { readFile } = await import("./ocr.js");
    const text = await readFile(file, (msg) => { status.textContent = msg; });
    $("text").value = text;
    status.textContent = "Done. Please check the words above match your letter (fix any mistakes), then tap Explain this.";
  } catch (e) {
    status.textContent = `Sorry, I couldn't read that file (${e.message}). You can type the important parts instead.`;
  }
});

// Open the page with #example (or #example=NAME) to see a sample letter explained.
const ex = location.hash.match(/^#example(?:=([a-z-]+))?$/);
if (ex) {
  fetch(`test/letters/${ex[1] || "medicaid-renewal"}.txt`).then((r) => r.text()).then((t) => { $("text").value = t; run(); });
}

if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
