// A tiny calendar file (.ics) so a deadline can go into the phone's calendar. All-day event, with a
// reminder 3 days before. No account, no upload: the file is made on the device.
import { toKey, addDays } from "./dates.js";

const esc = (s) => String(s).replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
const compact = (d) => toKey(d).replace(/-/g, "");

export function ics({ date, title, details }) {
  const uid = `${compact(date)}-${Math.random().toString(36).slice(2)}@plainletter`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//plainletter//EN", "BEGIN:VEVENT",
    `UID:${uid}`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${compact(date)}`, `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details || "")}`,
    "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
