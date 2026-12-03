// The "In short" box: one to three sentences put together from the facts by code (no AI).
// pretty(date) and when(daysLeft) format dates in the page language.
export function summary(f, L, pretty, when) {
  if (f.scam.level === "high") return [L.sumScam];
  const out = [];
  const dated = f.deadlines.filter((d) => d.date);
  const next = dated.find((d) => d.daysLeft == null || d.daysLeft >= 0);
  const passed = dated.filter((d) => d.daysLeft != null && d.daysLeft < 0);
  const main = f.actions.find((a) => !["call", "appeal", "report-change", "no-action"].includes(a.ids[0]));
  if (next) {
    out.push(main && !next.loss ? L.sumDo(L.actions[main.ids[0]], pretty(next.date), when(next.daysLeft)) : L.sumBy(pretty(next.date), when(next.daysLeft)));
    const loss = dated.find((d) => d.loss && d !== next && (d.daysLeft == null || d.daysLeft >= 0));
    if (loss) out.push(L.sumLoss(pretty(loss.date)));
  } else if (passed.length) {
    out.push(L.sumPassed(pretty(passed[passed.length - 1].date)));
  }
  // Deadlines counted from an unknown day ("within 3 days after service of this notice").
  const rel = f.deadlines.find((d) => !d.date);
  if (rel && !next) {
    out.push(L.sumRel(rel.relative.n, rel.relative.from));
    if (rel.relative.n <= 5) out.push(L.sumUrgent);
  }
  if (!next && !passed.length && !rel && !f.events.length) out.push(L.sumNoDate);
  const appt = f.events.find((e) => e.daysLeft == null || e.daysLeft >= 0);
  if (appt) out.push(L.sumAppt(pretty(appt.date), when(appt.daysLeft)));
  const phone = f.phones.find((p) => !p.tty);
  if (phone && f.scam.level === "none") out.push(L.sumCall(phone.number));
  return out;
}

