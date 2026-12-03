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
      const line = text.slice(i - lineLen, i);
      const nextLine = text.slice(i + 1, i + 3).trimStart();
      // A short line is a heading or a field ("Date: ...") unless it plainly continues: it ends with a comma
      // or the next line starts in lower case or with a digit (narrow table columns wrap like that).
      const continues = /[,(]\s*$/.test(line) || /^[a-z0-9áéíóúñ$]/.test(nextLine);
      if (text[i + 1] === "\n" || /[:;]\s*$/.test(line) || (lineLen < 55 && !continues)) flush(i + 1);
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
  // A letter's own date is printed on a short line by itself ("March 2, 2027" or "Date: 03/02/2027"), never inside a sentence.
  const top = dates.find((d) => {
    const st = sentenceAt(sents, d.start).text;
    return d.start < 300 && st.length < 40 && !DEADLINE_CUE.test(st) && !EVENT_CUE.test(st);
  });
  return top ? { ...top, guessed: true } : null;
}

// Each action has an English and a Spanish pattern; labels are translated in the page.
const ACTIONS = [
  { id: "return-form", re: /(?:\b(?:complete|fill (?:out|in)|sign)\b[^.]{0,60}\b(?:form|renewal|application|packet|page))|(?:\b(?:complete|llene|firme|rellene)\b[^.]{0,60}\b(?:formulario|renovación|solicitud|paquete))/i, label: "Fill out and sign the form" },
  { id: "send-docs", re: /(?:\b(?:send|submit|provide|return|upload|mail|fax|bring)\b[^.]{0,80}\b(?:proof|documents?|verification|pay stubs?|statements?|form|renewal|copy|copies|information))|(?:\b(?:envíe|entregue|presente|devuelva|traiga|proporcione)\b[^.]{0,80}\b(?:prueba|comprobante|documentos?|verificación|talones de pago|formulario|copias?|información))/i, label: "Send the papers they ask for" },
  { id: "call", re: /(?:\b(?:call|contact|phone)\b[^.]{0,40}\b(?:us|office|caseworker|worker|agency|number|at)\b)|(?:\b(?:llame|llámenos|comuníquese|contacte)\b)/i, label: "Call them" },
  { id: "pay", re: /(?:\b(?:pay(?:\s+(?:the|your|this|that|it|now|online|today|in full|by|before|\$))|payment (?:of|is due|due|must)|amount due|balance due|past due|you owe)\b)|(?:\b(?:pague|(?<!talones de )pago de|cantidad adeudada|saldo vencido|monto adeudado|saldo pendiente)\b)/i, label: "Pay an amount" },
  { id: "appeal", re: /(?:\b(?:appeal|fair hearing|request a hearing|ask for a hearing|disagree)\b)|(?:\b(?:apelar|apelación|audiencia imparcial|solicitar una audiencia|no está de acuerdo))/i, label: "You can appeal if you disagree" },
  { id: "appear", re: /(?:\b(?:appear|attend|report to|scheduled (?:for|on)|interview (?:is|on)|hearing (?:is|on|will be))\b)|(?:\b(?:preséntese|presentarse|asistir|su entrevista (?:es|será)|programad[ao] para))/i, label: "Show up for an appointment or hearing" },
  { id: "dispute", re: /(?:\bdispute\b)|(?:\b(?:disputar|disputa)\b)/i, label: "You can dispute it (ask them to prove you owe it)" },
  { id: "move-out", re: /(?:\b(?:deliver up possession|surrender possession|vacate|move out|quit the premises)\b)|(?:\b(?:desocupar|desaloje|entregar la posesión|mudarse)\b)/i, label: "They want you to pay or move out. Get legal help before you move" },
  { id: "report-change", re: /(?:\breport (?:any )?changes?\b)|(?:\breport(?:e|ar) (?:cualquier )?cambios?\b)/i, label: "Report changes" },
  { id: "no-action", re: /(?:\b(?:no action is needed|you do not need to do anything|no need to (?:do anything|respond)|no further action)\b)|(?:\b(?:no necesita hacer nada|no se requiere ninguna acción|no tiene que hacer nada)\b)/i, label: "No action is needed" },
];

const PHONE = /(?:\+?1[\s.-]?)?\(?\b([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})\b/g;
const TOLLFREE_WORDS = /\b1-?8(?:00|33|44|55|66|77|88)-(?!X{3})[A-Z]{3,}(?:-[A-Z]{2,})?\b/g; // 1-800-FLOWERS, not 1-800-XXX-XXXX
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
    // "as of" / "effective" a date is a past fact ("you owed $X as of Feb 3") unless something ends then
    // ("we are ending your benefits as of August 1").
    const pre = text.slice(Math.max(0, d.start - 25), d.start);
    if (/(?:period of|from|since|dated|beginning|starting|born)\s*$/i.test(pre)) skip.add(d.start);
    else if (/(?:as of|effective(?: on)?|a partir del?)\s*$/i.test(pre) && !LOSS_CUE.test(sentenceAt(sents, d.start).text)) skip.add(d.start);
  });

  // Absolute deadlines and events.
  for (const d of dates) {
    if (ld && d.start === ld.start) continue;
    if (skip.has(d.start)) continue;
    const s = sentenceAt(sents, d.start);
    // A date on a labelled line ("Date: Monday, September 21, 2020") takes its meaning from the lines just above
    // ("We have scheduled an interview for you:").
    const labelled = /^\s*(?:date|fecha|when|cuándo|day|día)\s*:/i.test(s.text) || s.text.replace(d.text, "").replace(/[\s,.]/g, "").length < 12;
    const ctx = labelled ? sents.filter((x) => x.end <= s.start && s.start - x.end < 250).slice(-3).map((x) => x.text).join(" ") + " " + s.text : s.text;
    // The words right before a date decide most cases: "by / before / no later than DATE" is a deadline, and
    // "disconnected / ends / terminated ... on DATE" is the day something is lost, not an appointment.
    const pre = text.slice(Math.max(0, d.start - 30), d.start);
    const byDate = /\b(?:by|before|no later than|not later than|on or before|until|due|antes del?|a más tardar(?: el)?|hasta el)\s*$/i.test(pre);
    const clause = s.text.slice(0, Math.max(0, d.start - s.start)).split(/[,;]|\bunless\b|\bif\b|\ba menos que\b|\bsi\b/i).pop();
    const lossHere = LOSS_CUE.test(clause);
    const isEvent = !byDate && !lossHere && EVENT_CUE.test(ctx) && !/\b(request|ask for)\b[^.]{0,20}\bhearing\b/i.test(s.text);
    const isDeadline = byDate || lossHere || DEADLINE_CUE.test(ctx) || LOSS_CUE.test(ctx);
    const item = { date: d.date, key: toKey(d.date), src: { start: d.start, end: d.end }, sentence: { start: s.start, end: s.end }, text: s.text, loss: byDate ? lossHere : LOSS_CUE.test(s.text) };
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
    if (!base) facts.notes.push({ id: r.from === "receipt" ? "receipt" : r.from === "service" ? "service" : "unclear", n: r.n, business: r.business, text: r.text });
    if (r.n <= 5 && !facts.notes.some((x) => x.id === "short")) facts.notes.push({ id: "short" });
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
    // The person's own number ("Phone number on file: ...") is not one to call.
    if (/(on file|your (?:phone|telephone|number)|en archivo|su (?:teléfono|número))\W{0,3}$/i.test(text.slice(Math.max(0, r.index - 30), r.index))) continue;
    const number = `(${r[1]}) ${r[2]}-${r[3]}`;
    const tty = /\b(?:TTY|TDD|TTD)\b\W{0,4}$/i.test(before);
    const seenP = facts.phones.find((p) => p.number === number);
    if (!seenP) facts.phones.push({ number, src: { start: r.index, end: r.index + r[0].length }, text: s.text, tty, ttyAvailable: !tty && /\b(TTY|TDD|711)\b/i.test(s.text) });
  }
  const tf = new RegExp(TOLLFREE_WORDS.source, "g");
  while ((r = tf.exec(text))) if (!facts.phones.some((p) => p.number === r[0])) facts.phones.push({ number: r[0], tty: false, src: { start: r.index, end: r.index + r[0].length }, text: sentenceAt(sents, r.index).text });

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
