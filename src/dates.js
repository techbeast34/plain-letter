// Date finding and deadline arithmetic. Pure functions, no dependencies.
// Every match keeps its character offsets so the UI can highlight where it came from.

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4,
  jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
  // Spanish
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7,
  septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

// Dates are plain {y, m, d} objects (month 0-11) to avoid time zone surprises.
export function ymd(y, m, d) {
  const t = new Date(Date.UTC(y, m, d));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}
export function valid(y, m, d) {
  const t = ymd(y, m, d);
  return t.y === y && t.m === m && t.d === d;
}
export function toKey(x) {
  return `${x.y}-${String(x.m + 1).padStart(2, "0")}-${String(x.d).padStart(2, "0")}`;
}
export function addDays(x, n) {
  return ymd(x.y, x.m, x.d + n);
}
export function dayOfWeek(x) {
  return new Date(Date.UTC(x.y, x.m, x.d)).getUTCDay();
}
export function addBusinessDays(x, n) {
  let cur = x;
  let left = n;
  while (left > 0) {
    cur = addDays(cur, 1);
    const w = dayOfWeek(cur);
    if (w !== 0 && w !== 6) left--;
  }
  return cur;
}
export function compare(a, b) {
  return toKey(a) < toKey(b) ? -1 : toKey(a) > toKey(b) ? 1 : 0;
}
export function daysBetween(a, b) {
  return Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 86400000);
}
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function pretty(x) {
  return `${DOW[dayOfWeek(x)]}, ${LONG[x.m]} ${x.d}, ${x.y}`;
}

function year2(y) {
  return y < 100 ? 2000 + y : y;
}

// Find all absolute dates in text. Returns [{date, start, end, text}] sorted by position.
export function findDates(text) {
  const out = [];
  const push = (y, m, d, idx, len) => {
    if (!valid(y, m, d) || y < 1990 || y > 2100) return;
    if (out.some((o) => idx < o.end && idx + len > o.start)) return; // overlap
    out.push({ date: ymd(y, m, d), start: idx, end: idx + len, text: text.slice(idx, idx + len) });
  };
  let r;
  // "January 5, 2027", "Jan. 5 2027", "January 5th, 2027"
  const a = new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi");
  while ((r = a.exec(text))) push(+r[3], MONTHS[r[1].toLowerCase()], +r[2], r.index, r[0].length);
  // "5 January 2027"
  const b = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_RE})\\.?,?\\s+(\\d{4})\\b`, "gi");
  while ((r = b.exec(text))) push(+r[3], MONTHS[r[2].toLowerCase()], +r[1], r.index, r[0].length);
  // Spanish "3 de diciembre de 2026", "3 de diciembre del 2026"
  const es = new RegExp(`\\b(\\d{1,2})\\s+de\\s+(${MONTH_RE})\\s+(?:de\\s+|del\\s+)?(\\d{4})\\b`, "gi");
  while ((r = es.exec(text))) push(+r[3], MONTHS[r[2].toLowerCase()], +r[1], r.index, r[0].length);
  // ISO "2027-01-05"
  const c = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  while ((r = c.exec(text))) push(+r[1], +r[2] - 1, +r[3], r.index, r[0].length);
  // US numeric "01/05/2027", "1/5/27", "1-5-2027"
  const d = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/g;
  while ((r = d.exec(text))) push(year2(+r[3]), +r[1] - 1, +r[2], r.index, r[0].length);
  return out.sort((x, y) => x.start - y.start);
}

const NUMWORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30,
  forty: 40, "forty-five": 45, sixty: 60, ninety: 90,
  uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  quince: 15, veinte: 20, treinta: 30, cuarenta: 40, sesenta: 60, noventa: 90,
};

// "within 10 days of the date of this notice", "within thirty (30) calendar days after you receive",
// "no later than 15 business days from the date on this letter". Returns [{n, business, from, start, end, text}].
// from: "notice" (date on the letter), "receipt" (when you got it) or "unknown".
export function findRelative(text) {
  const out = [];
  const re = /\b(?:within|in|no later than|not later than|not more than|before)\s+(?:the\s+next\s+)?([a-z-]+|\d{1,3})(?:\s*\((\d{1,3})\))?\s+(calendar\s+|business\s+|working\s+)?days?\b([^.;:]{0,80})/gi;
  let r;
  while ((r = re.exec(text))) {
    const word = r[1].toLowerCase();
    const n = r[2] ? +r[2] : /^\d+$/.test(word) ? +word : NUMWORDS[word];
    if (!n) continue;
    const tail = r[4].toLowerCase();
    let from = "unknown";
    if (/(date|mailing|mailed|issued|sent|print)/.test(tail) && /(notice|letter|this|it was|mailed|mailing)/.test(tail)) from = "notice";
    else if (/(receiv|get this|got this)/.test(tail)) from = "receipt";
    else if (/(service|served|deliver|posting|posted)/.test(tail)) from = "service";
    out.push({
      n, business: /business|working/i.test(r[3] || ""), from,
      start: r.index, end: r.index + r[0].length, text: r[0].trim(),
    });
  }
  // Spanish: "dentro de 10 días a partir de la fecha de este aviso", "en un plazo de diez (10) días hábiles"
  const es = /\b(?:dentro de(?: los)?|en un plazo de|a más tardar(?: en)?|antes de)\s+(?:los\s+)?(?:próximos\s+)?([a-záéíóú]+|\d{1,3})(?:\s*\((\d{1,3})\))?\s+días(\s+hábiles|\s+laborables|\s+calendario)?\b([^.;:]{0,80})/gi;
  while ((r = es.exec(text))) {
    const word = r[1].toLowerCase();
    const n = r[2] ? +r[2] : /^\d+$/.test(word) ? +word : NUMWORDS[word];
    if (!n) continue;
    const tail = r[4].toLowerCase();
    let from = "unknown";
    if (/fecha/.test(tail) && /(aviso|carta|notificación|envío|enviad)/.test(tail)) from = "notice";
    else if (/recib/.test(tail)) from = "receipt";
    else if (/(entrega|notificad|entregad)/.test(tail)) from = "service";
    out.push({ n, business: /hábiles|laborables/i.test(r[3] || ""), from, start: r.index, end: r.index + r[0].length, text: r[0].trim() });
  }
  return out;
}
