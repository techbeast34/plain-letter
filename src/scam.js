// Warning signs that a message may be a scam. Each flag explains itself in plain words and
// points at the text that triggered it. These are signs, not proof: real agencies rarely
// do any of these things, so a flag means "check by calling the number you already know".

const RULES = [
  { id: "gift-card", re: /\b(gift ?cards?|itunes|google play cards?|steam cards?|apple cards?|tarjetas? de regalo)\b/i, weight: 3,
    say: "Asks about gift cards. No government office or real company asks you to pay with gift cards." },
  { id: "crypto", re: /\b(bitcoin|crypto(?:currency)?|usdt|btc|bitcoin atm|crypto atm|criptomonedas?|cajero de bitcoin)\b/i, weight: 3,
    say: "Mentions cryptocurrency. Government offices never take payment in crypto." },
  { id: "wire", re: /\b(wire transfer|western union|moneygram|zelle|cash app|venmo|transferencia bancaria|giro)\b/i, weight: 2,
    say: "Asks for a payment app or wire transfer. These are hard to get back if it's a scam." },
  { id: "urgent", re: /\b(immediately|within 24 hours|within 48 hours|act now|final (?:notice|warning)|today only|urgent|avoid (?:a |additional )?(?:late )?(?:fee|penalt)|will be (?:suspended|arrested|prosecuted)|inmediatamente|urgente|en 24 horas|en 48 horas|último aviso|aviso final|evite (?:un |una )?(?:cargo|multa|recargo))\b/i, weight: 1,
    say: "Pushes you to act right now. Pressure is a common scam trick (though real notices can be urgent too)." },
  { id: "arrest", re: /\b(arrest(?:ed)?|warrant|police will|jail|deport)/i, weight: 2,
    say: "Threatens arrest or police. Agencies don't threaten arrest by text, email or phone call." },
  { id: "secret", re: /\b(don'?t tell|do not tell|keep this (?:confidential|secret)|do not discuss|no le diga|no se lo diga|manténgalo en secreto|confidencial)\b/i, weight: 3,
    say: "Tells you to keep it secret. Scammers do this so no one can warn you." },
  { id: "verify-account", re: /\b(verify your (?:account|identity|information)|confirm your (?:account|details|ssn|social)|update your (?:payment|billing) (?:info|information|details)|re-?activate|verifique su (?:cuenta|identidad)|confirme sus datos|actualice su (?:información|pago))\b/i, weight: 2,
    say: "Asks you to 'verify' or 'update' your account through a link. Go to the official site yourself instead." },
  { id: "reply-code", re: /\b(reply (?:with )?(?:y|yes|stop|the code)|send (?:us )?the code|verification code|responda (?:con )?(?:s|sí|si|y)\b|código de verificación|envíe el código)\b/i, weight: 2,
    say: "Asks you to reply or share a code. Never share a code someone texts you." },
  { id: "prize", re: /\b(you(?:'ve| have) won|winner|lottery|sweepstakes|claim your (?:prize|reward|refund)|ha ganado|ganador|premio|reclame su (?:premio|reembolso))\b/i, weight: 2,
    say: "Says you won something or are owed money. Unexpected prizes and refunds are a classic scam." },
];

const SHORTENERS = /\b(bit\.ly|tinyurl\.com|t\.co|is\.gd|cutt\.ly|rb\.gy|tiny\.cc|ow\.ly)\b/i;
const URL = /\b(?:https?:\/\/)?((?:[a-z0-9-]+\.)+([a-z]{2,}))(?:\/[^\s)]*)?/gi;
const ODD_TLD = /^(xyz|top|icu|info|click|link|live|site|online|vip|cc|buzz|shop|cfd|sbs|bond|win|rest)$/i;
const BRAND_WORDS = /(peaje|ezpass|e-zpass|sunpass|fastrak|toll|dmv|usps|irs|ssa|medicaid|paypal|amazon|bank|chase|wellsfargo|apple)/i;

export function scamFlags(text) {
  const flags = [];
  for (const r of RULES) {
    const m = r.re.exec(text);
    if (m) flags.push({ id: r.id, weight: r.weight, say: r.say, src: { start: m.index, end: m.index + m[0].length } });
  }
  let m;
  const urlRe = new RegExp(URL.source, "gi");
  while ((m = urlRe.exec(text))) {
    const host = m[1].toLowerCase();
    const tld = m[2].toLowerCase();
    if (host.includes("@") || /\.(pdf|jpg|png)$/.test(host)) continue;
    const src = { start: m.index, end: m.index + m[0].length };
    if (SHORTENERS.test(host)) flags.push({ id: "short-link", weight: 2, say: `Uses a shortened link (${host}) that hides where it really goes.`, src, host, tld });
    else if (BRAND_WORDS.test(host) && !/\.(gov|us)$/.test(host) && tld !== "com") flags.push({ id: "lookalike", weight: 3, say: `The link "${host}" uses a name you'd trust but isn't an official address. Don't tap it.`, src, host, tld });
    else if (ODD_TLD.test(tld)) flags.push({ id: "odd-domain", weight: 2, say: `The link ends in ".${tld}", which official offices don't use.`, src, host, tld });
    else if (/[a-z]+-[a-z]+-?(?:pay|toll|service|verify|secure|update|login)/i.test(host)) flags.push({ id: "lookalike", weight: 2, say: `The link "${host}" looks made up to seem official.`, src, host, tld });
  }
  const score = flags.reduce((s, f) => s + f.weight, 0);
  const level = score >= 4 ? "high" : score >= 2 ? "some" : "none";
  return { level, score, flags };
}
