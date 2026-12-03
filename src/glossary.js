// Hard words that show up in official letters, explained in plain words (English and Spanish).
// Definitions are general, not legal advice. Each entry: patterns to find it, and the explanation.

export const TERMS = [
  { id: "renewal", re: /\b(redetermination|renewal|recertification|recertify|redeterminación|recertificación)\b/i,
    en: "Checking again if you still qualify. You usually have to send back a form by a date.",
    es: "Revisar otra vez si usted todavía califica. Normalmente tiene que devolver un formulario antes de una fecha." },
  { id: "verification", re: /\b(verification|verify|proof|verificación|comprobante)\b/i,
    en: "Papers that show something is true, like pay stubs for your income or a lease for your rent.",
    es: "Papeles que muestran que algo es cierto, como talones de pago para sus ingresos o un contrato para su alquiler." },
  { id: "fair-hearing", re: /\b(fair hearing|administrative hearing|audiencia imparcial|audiencia administrativa)\b/i,
    en: "A meeting with a judge or hearing officer who did not make the decision. You can explain why you think it is wrong. It is free.",
    es: "Una reunión con un juez u oficial que no tomó la decisión. Usted puede explicar por qué cree que está mal. Es gratis." },
  { id: "appeal", re: /\b(appeal|apelación|apelar)\b/i,
    en: "Asking for a decision to be looked at again because you think it is wrong. There is usually a deadline.",
    es: "Pedir que revisen otra vez una decisión porque usted cree que está mal. Normalmente hay una fecha límite." },
  { id: "continue-benefits", re: /\b(continued benefits|continue (?:to get|receiving) (?:your )?benefits|aid paid pending|beneficios continuos)\b/i,
    en: "If you appeal quickly (often within 10 days), you may keep getting benefits until the hearing. You may have to pay them back if you lose.",
    es: "Si apela rápido (muchas veces dentro de 10 días), puede seguir recibiendo beneficios hasta la audiencia. Puede que tenga que devolverlos si pierde." },
  { id: "procedural", re: /\b(failure to (?:provide|return|comply)|did not (?:return|provide)|procedural)\b/i,
    en: "Your benefits are stopping because a form or paper was missing, not because you don't qualify. Sending it in can often fix this.",
    es: "Sus beneficios se suspenden porque faltó un formulario o papel, no porque no califique. Enviarlo muchas veces lo arregla." },
  { id: "overpayment", re: /\b(overpayment|overissuance|sobrepago)\b/i,
    en: "They say they paid you more than you should have gotten and may ask for it back. You can ask how they figured it and appeal, or ask for a waiver.",
    es: "Dicen que le pagaron más de lo que le tocaba y pueden pedir que lo devuelva. Puede preguntar cómo lo calcularon, apelar o pedir una exención." },
  { id: "eligibility", re: /\b(eligible|eligibility|ineligible|elegible|elegibilidad)\b/i,
    en: "Whether you qualify for the program.",
    es: "Si usted califica para el programa." },
  { id: "household", re: /\b(household|hogar|unidad familiar)\b/i,
    en: "The people the office counts together: usually people who live with you, and for some programs only those you buy food or file taxes with.",
    es: "Las personas que la oficina cuenta juntas: normalmente quienes viven con usted y, en algunos programas, solo con quienes compra comida o declara impuestos." },
  { id: "premium", re: /\b(premium|prima)\b/i,
    en: "A monthly amount you pay to keep insurance, even if you don't use it.",
    es: "Una cantidad mensual que paga para mantener un seguro, aunque no lo use." },
  { id: "pay-or-quit", re: /\b(pay or quit|notice to quit|notice to vacate|pague o desocupe|aviso de desalojo)\b/i,
    en: "The landlord says to pay or move out by a short deadline. This is the first step, not an eviction yet: only a court can order you out.",
    es: "El propietario dice que pague o se vaya en poco tiempo. Es el primer paso, todavía no es un desalojo: solo una corte puede ordenar que se vaya." },
  { id: "unlawful-detainer", re: /\b(unlawful detainer|summary possession|forcible entry|retención ilícita)\b/i,
    en: "An eviction court case. You must answer by the court's deadline or you can lose automatically.",
    es: "Un caso de desalojo en la corte. Debe responder antes de la fecha límite de la corte o puede perder automáticamente." },
  { id: "summons", re: /\b(summons|citación|emplazamiento)\b/i,
    en: "A paper saying you are being sued and must respond to the court by a deadline.",
    es: "Un papel que dice que lo están demandando y que debe responder a la corte antes de una fecha límite." },
  { id: "default", re: /\b(default judgment|judgment by default|sentencia en rebeldía)\b/i,
    en: "If you don't respond in time, the other side can win automatically.",
    es: "Si no responde a tiempo, la otra parte puede ganar automáticamente." },
  { id: "deficiency", re: /\b(notice of deficiency|statutory notice|proposed (?:changes|adjustment)|underreported|aviso de deficiencia)\b/i,
    en: "The IRS thinks you owe more tax. You can agree, or send papers showing why it's wrong, before the deadline.",
    es: "El IRS cree que usted debe más impuestos. Puede aceptar o enviar papeles que muestren por qué está mal, antes de la fecha límite." },
  { id: "validation", re: /\b(validation notice|validate the debt|dispute (?:the|this) debt|validación de la deuda|disputar la deuda)\b/i,
    en: "You can ask the debt collector to prove the debt is yours and the amount is right. Ask in writing before the date in the letter.",
    es: "Puede pedirle al cobrador que pruebe que la deuda es suya y que la cantidad es correcta. Pídalo por escrito antes de la fecha de la carta." },
  { id: "eob", re: /\b(explanation of benefits|EOB|explicación de beneficios)\b/,
    en: "A summary from your insurance of what a visit cost and what they paid. It is not a bill.",
    es: "Un resumen de su seguro sobre cuánto costó una visita y cuánto pagaron. No es una factura." },
  { id: "deductible", re: /\b(deductible|deducible)\b/i,
    en: "The amount you pay for care each year before insurance starts paying.",
    es: "Lo que usted paga por atención médica cada año antes de que el seguro empiece a pagar." },
  { id: "arrears", re: /\b(arrears|arrearage|delinquent|atrasos|morosidad)\b/i,
    en: "Money that is past due.",
    es: "Dinero que ya está vencido." },
  { id: "medical-certificate", re: /\b(medical certificat(?:e|ion)|certificado médico)\b/i,
    en: "A note from a doctor that can delay a utility shut-off when someone in the home is seriously ill.",
    es: "Una nota de un médico que puede retrasar un corte de servicio cuando alguien en el hogar está gravemente enfermo." },
  { id: "tty", re: /\b(TTY|TDD|711)\b/,
    en: "A phone service for people who are deaf, hard of hearing or have trouble speaking.",
    es: "Un servicio telefónico para personas sordas, con problemas de audición o del habla." },
];

// Returns the terms found in the text, in order of first appearance, with where they appear.
export function findTerms(text) {
  const out = [];
  for (const t of TERMS) {
    const m = t.re.exec(text);
    if (m) out.push({ id: t.id, word: m[0], en: t.en, es: t.es, src: { start: m.index, end: m.index + m[0].length } });
  }
  return out.sort((a, b) => a.src.start - b.src.start);
}
