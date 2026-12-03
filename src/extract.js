// Turn the text of a letter or message into facts a person can act on.
// Rules only: no model, no network. Every fact carries {start, end} offsets into the original text
// so the UI can show exactly where it came from.

import { findDates, findRelative, addDays, addBusinessDays, compare, daysBetween, toKey } from "./dates.js";
import { classify } from "./kinds.js";
import { scamFlags } from "./scam.js";

// Sentence spans with offsets. A period only ends a sentence when followed by space (so "$50.00" and
// "example.com/pay" stay whole) and not after a common abbreviation ("8 a.m.", "Dr."). A single line
// break ends a sentence only after a short line (headings, "Date: ..."); long lines are treated as
// wrapped text, which is what photos and PDFs produce.
const ABBR = /(?:\b(?:a\.m|p\.m|e\.g|i\.e|u\.s|mr|mrs|ms|dr|st|no|vs|etc|inc|jr|sr|dept|ext|approx|[a-z]))$/i;
export function sentences(text) {
  const out = [];
  let start = 0;
  const flush = (end) => {
    const raw = text.slice(start, end);
    const t = raw.trim();
    if (t) {
      const lead = raw.length - raw.trimStart().length;
      out.push({ start: start + lead, end: start + lead + t.length, text: t });
    }
    start = end;
  };
  let lineStart = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") {
      const lineLen = i - lineStart;
      lineStart = i + 1;
      if (text[i + 1] === "\n" || lineLen < 55 || /[:;]\s*$/.test(text.slice(i - 2, i))) flush(i + 1);
      continue;
    }
    if (c === "." || c === "!" || c === "?") {
      let j = i;
      while (j + 1 < text.length && /[.!?)"'\u201d\u2019]/.test(text[j + 1])) j++;
      const next = text[j + 1];
      if (next !== undefined && !/\s/.test(next)) continue;
      if (c === "." && ABBR.test(text.slice(Math.max(0, i - 8), i))) continue;
      flush(j + 1);
      i = j;
    }
  }
  flush(text.length);
  return out;
}
function sentenceAt(sents, pos) {
  return sents.find((s) => pos >= s.start && pos < s.end) || { start: pos, end: pos, text: "" };
}

const DEADLINE_CUE = /\b(by|before|no later than|not later than|on or before|due|deadline|must|until|expires?|ends?|last day|respond|return|submit|send|pay|appeal|request a (?:fair )?hearing|or (?:your|you)|antes del?|a más tardar|fecha límite|vence|vencimiento|debe|tiene que|devuelva|envíe|pague|apelar|solicitar una audiencia|hasta el)\b/i;
const LETTER_DATE_CUE = /\b(date of (?:this )?notice|notice date|date mailed|mailing date|date issued|issue date|letter date|^date|fecha del aviso|fecha de este aviso|fecha de la carta|fecha de envío|^fecha)\b/i;
const EVENT_CUE = /\b(hearing|appointment|interview|court|appear|scheduled|meeting|entrevista|cita|audiencia|tribunal|presentarse|programad[ao])\b/i;
const LOSS_CUE = /\b(end|ends|stop|stopped|terminat|close|closed|cancel|lose|lost|disconnect|shut ?off|evict|reduc|denied|suspend|termina|cancela|perder|perderá|desconect|corte de|corte del|desaloj|negad|suspende)/i;

// Which date is the date of the letter itself?
function letterDate(text, dates, sents) {
  for (const d of dates) {
    const s = sentenceAt(sents, d.start);
    const before = text.slice(Math.max(0, d.start - 40), d.start);
    if (LETTER_DATE_CUE.test(before) || LETTER_DATE_CUE.test(s.text.slice(0, 30))) return d;
  }
  // Otherwise: a date alone near the top (first 300 chars) with no deadline words around it.
  const top = dates.find((d) => d.start < 300 && !DEADLINE_CUE.test(sentenceAt(sents, d.start).text));
  return top || null;
}

// Each action has an English and a Spanish pattern; labels are translated in the page.
const ACTIONS = [
  { id: "return-form", re: /(?:\b(?:complete|fill (?:out|in)|sign)\b[^.]{0,60}\b(?:form|renewal|application|packet|page))|(?:\b(?:complete|llene|firme|rellene)\b[^.]{0,60}\b(?:formulario|renovación|solicitud|paquete))/i, label: "Fill out and sign the form" },
  { id: "send-docs", re: /(?:\b(?:send|submit|provide|return|upload|mail|fax|bring)\b[^.]{0,80}\b(?:proof|documents?|verification|pay stubs?|statements?|form|renewal|copy|copies|information))|(?:\b(?:envíe|entregue|presente|devuelva|traiga|proporcione)\b[^.]{0,80}\b(?:prueba|comprobante|documentos?|verificación|talones de pago|formulario|copias?|información))/i, label: "Send the papers they ask for" },
  { id: "call", re: /(?:\b(?:call|contact|phone)\b[^.]{0,40}\b(?:us|office|caseworker|worker|agency|number|at)\b)|(?:\b(?:llame|llámenos|comuníquese|contacte)\b)/i, label: "Call them" },
  { id: "pay", re: /(?:\b(?:pay(?! ?stubs?| ?checks?| period| date)|payment of|amount due|balance due|past due)\b)|(?:\b(?:pague|(?<!talones de )pago de|cantidad adeudada|saldo vencido|monto adeudado|saldo pendiente)\b)/i, label: "Pay an amount" },
  { id: "appeal", re: /(?:\b(?:appeal|fair hearing|request a hearing|ask for a hearing|disagree)\b)|(?:\b(?:apelar|apelación|audiencia imparcial|solicitar una audiencia|no está de acuerdo))/i, label: "You can appeal if you disagree" },
  { id: "appear", re: /(?:\b(?:appear|attend|report to|scheduled (?:for|on)|interview (?:is|on)|hearing (?:is|on|will be))\b)|(?:\b(?:preséntese|presentarse|asistir|su entrevista (?:es|será)|programad[ao] para))/i, label: "Show up for an appointment or hearing" },
  { id: "dispute", re: /(?:\bdispute\b)|(?:\b(?:disputar|disputa)\b)/i, label: "You can dispute it (ask them to prove you owe it)" },
  { id: "move-out", re: /(?:\b(?:deliver up possession|surrender possession|vacate|move out|quit the premises)\b)|(?:\b(?:desocupar|desaloje|entregar la posesión|mudarse)\b)/i, label: "They want you to pay or move out. Get legal help before you move" },
  { id: "report-change", re: /(?:\breport (?:any )?changes?\b)|(?:\breport(?:e|ar) (?:cualquier )?cambios?\b)/i, label: "Report changes" },
  { id: "no-action", re: /(?:\b(?:no action is needed|you do not need to do anything|no need to (?:do anything|respond)|no further action)\b)|(?:\b(?:no necesita hacer nada|no se requiere ninguna acción|no tiene que hacer nada)\b)/i, label: "No action is needed" },
];

const PHONE = /(?:\+?1[\s.-]?)?\(?\b([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/g;
const TOLLFREE_WORDS = /\b1-?8(?:00|33|44|55|66|77|88)-[A-Z]{3,}/g;
const MONEY = /\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\$\s?\d+(?:\.\d{2})?/g;
const ID_LABEL = /\b(case (?:number|no\.?|#)|client id|member id|recipient id|account (?:number|no\.?|#)|social security number|ssn|medicaid id|claim (?:number|no\.?|#)|reference (?:number|no\.?|#)|notice (?:number|no\.?|#)|docket (?:number|no\.?)|número de caso|número de cuenta|número de seguro social|número de referencia|número de identificación)\s*[:#]?\s*([A-Z0-9][A-Z0-9-]{3,})/gi;
const URL = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:gov|com|org|net|us|info|xyz|top|io|co|me|live|site|online|click|link|ly)(?:\/[^\s)]*)?/gi;

// Which language is the letter mostly in? ("en" or "es"; bilingual letters count words of each.)
export function language(text) {
  const t = ` ${text.toLowerCase()} `;
  const count = (ws) => ws.reduce((n, w) => n + (t.split(` ${w} `).length - 1), 0);
  const es = count(["de", "la", "que", "el", "su", "para", "usted", "los", "las", "por", "una", "con", "si", "del"]);
  const en = count(["the", "you", "your", "to", "of", "and", "if", "for", "we", "this", "is", "will", "by"]);
  return es > en ? "es" : "en";
}

export function mask(id) {
  const s = id.replace(/[^A-Z0-9]/gi, "");
  return s.length <= 4 ? "••••" : "•".repeat(Math.min(6, s.length - 4)) + s.slice(-4);
}

// today: {y,m,d}; used to say "in 9 days" / "already passed".
export function analyze(text, today) {
  const sents = sentences(text);
  const dates = findDates(text);
  const ld = letterDate(text, dates, sents);
  const facts = { lang: language(text), kind: classify(text), letterDate: ld, deadlines: [], events: [], actions: [], phones: [], amounts: [], ids: [], links: [], scam: scamFlags(text), notes: [] };

  // Dates that describe a period ("March 1 through March 31") or a past fact ("as of Feb 3") aren't deadlines.
  const skip = new Set();
  dates.forEach((d, i) => {
    const next = dates[i + 1];
    if (next && /^\s*(?:through|thru|to|-|\u2013|\u2014)\s*$/i.test(text.slice(d.end, next.start))) { skip.add(d.start); skip.add(next.start); }
    if (/(?:period of|from|as of|since|dated|beginning|starting|born|effective)\s*$/i.test(text.slice(Math.max(0, d.start - 25), d.start))) skip.add(d.start);
  });

  // Absolute deadlines and events.
  for (const d of dates) {
    if (ld && d.start === ld.start) continue;
    if (skip.has(d.start)) continue;
    const s = sentenceAt(sents, d.start);
    const isEvent = EVENT_CUE.test(s.text) && !/\b(request|ask for)\b[^.]{0,20}\bhearing\b/i.test(s.text);
    const isDeadline = DEADLINE_CUE.test(s.text) || LOSS_CUE.test(s.text);
    const item = { date: d.date, key: toKey(d.date), src: { start: d.start, end: d.end }, sentence: { start: s.start, end: s.end }, text: s.text, loss: LOSS_CUE.test(s.text) };
    if (isEvent) facts.events.push(item);
    else if (isDeadline) facts.deadlines.push(item);
  }

  // Relative deadlines ("within 10 days of the date of this notice").
  for (const r of findRelative(text)) {
    const s = sentenceAt(sents, r.start);
    const base = r.from === "notice" ? ld?.date : null;
    const date = base ? (r.business ? addBusinessDays(base, r.n) : addDays(base, r.n)) : null;
    facts.deadlines.push({
      date, key: date ? toKey(date) : null, relative: r, src: { start: r.start, end: r.end },
      sentence: { start: s.start, end: s.end }, text: s.text, loss: LOSS_CUE.test(s.text),
      estimate: !base,
    });
    const span = `${r.n} ${r.business ? "business " : ""}day${r.n === 1 ? "" : "s"}`;
    if (!base) facts.notes.push(r.from === "receipt"
      ? `One deadline counts from the day you received the letter (${span}). Write down the day it arrived.`
      : r.from === "service"
        ? `One deadline counts from the day this notice was given to you or posted (${span}). That can be very soon: get help today.`
        : `One deadline is "${r.text}", and the letter date wasn't clear. Count from the date printed on the letter to be safe.`);
    if (r.n <= 5 && !facts.notes.some((n) => n.startsWith("This deadline is very short"))) facts.notes.push("This deadline is very short. If it's about your home, benefits or a court case, contact free legal aid right away (in the US, call 211).");
  }

  // One entry per date (the first sentence that mentions it; a loss anywhere marks it), soonest first.
  const byKey = new Map();
  facts.deadlines = facts.deadlines.filter((x) => {
    const k = x.key ?? `?${x.sentence.start}`;
    const prev = byKey.get(k);
    if (prev) { prev.loss ||= x.loss; return false; }
    byKey.set(k, x);
    return true;
  }).sort((a, b) => (a.date && b.date ? compare(a.date, b.date) : a.date ? -1 : 1));
  facts.events.sort((a, b) => compare(a.date, b.date));

  if (today) {
    for (const x of [...facts.deadlines, ...facts.events]) if (x.date) x.daysLeft = daysBetween(today, x.date);
  }

  for (const a of ACTIONS) {
    const re = new RegExp(a.re.source, "gi");
    const m = re.exec(text);
    if (m) {
      const s = sentenceAt(sents, m.index);
      facts.actions.push({ id: a.id, label: a.label, src: { start: m.index, end: m.index + m[0].length }, sentence: { start: s.start, end: s.end }, text: s.text });
    }
  }
  if (facts.actions.some((a) => a.id !== "no-action")) facts.actions = facts.actions.filter((a) => a.id !== "no-action");
  // One entry per sentence: "Fill out and sign the form; send the papers they ask for".
  const bySentence = new Map();
  for (const a of facts.actions) {
    const prev = bySentence.get(a.sentence.start);
    if (prev) { prev.ids.push(a.id); prev.label += "; " + a.label.charAt(0).toLowerCase() + a.label.slice(1); }
    else bySentence.set(a.sentence.start, { ...a, ids: [a.id] });
  }
  facts.actions = [...bySentence.values()];

  let r;
  const phoneRe = new RegExp(PHONE.source, "g");
  while ((r = phoneRe.exec(text))) {
    const s = sentenceAt(sents, r.index);
    const before = text.slice(Math.max(0, r.index - 12), r.index);
    if (/fax/i.test(before) || /\bfax\b/i.test(s.text.slice(0, r.index - s.start))) continue;
    const number = `(${r[1]}) ${r[2]}-${r[3]}`;
    if (!facts.phones.some((p) => p.number === number)) facts.phones.push({ number, src: { start: r.index, end: r.index + r[0].length }, text: s.text, tty: /\b(TTY|TDD|711)\b/i.test(s.text) });
  }
  const tf = new RegExp(TOLLFREE_WORDS.source, "g");
  while ((r = tf.exec(text))) facts.phones.push({ number: r[0], src: { start: r.index, end: r.index + r[0].length }, text: sentenceAt(sents, r.index).text });

  const moneyRe = new RegExp(MONEY.source, "g");
  while ((r = moneyRe.exec(text))) {
    const s = sentenceAt(sents, r.index);
    if (facts.amounts.some((a) => a.amount === r[0].replace(/\s/g, ""))) continue;
    facts.amounts.push({ amount: r[0].replace(/\s/g, ""), src: { start: r.index, end: r.index + r[0].length }, text: s.text });
  }
  const idRe = new RegExp(ID_LABEL.source, "gi");
  while ((r = idRe.exec(text))) {
    const vStart = r.index + r[0].lastIndexOf(r[2]);
    facts.ids.push({ label: r[1], masked: mask(r[2]), src: { start: vStart, end: vStart + r[2].length } });
  }
  const urlRe = new RegExp(URL.source, "gi");
  while ((r = urlRe.exec(text))) {
    if (/@/.test(text.slice(Math.max(0, r.index - 1), r.index))) continue; // part of an email address
    facts.links.push({ url: r[0], src: { start: r.index, end: r.index + r[0].length } });
  }
  return facts;
}
