// What kind of letter is this? Keyword scoring, explainable: we return the words that matched.

export const KINDS = [
  { id: "health-renewal", name: "Health coverage renewal (Medicaid / CHIP)", words: ["medicaid", "chip", "renewal", "renew your coverage", "redetermination", "eligibility review", "health coverage", "medi-cal", "masshealth", "badgercare", "apple health", "renovación", "cobertura de salud", "renovar su cobertura", "revisión de elegibilidad"], strong: ["medicaid", "chip", "medi-cal", "masshealth", "badgercare", "apple health", "medical assistance"],
    plain: "Your health coverage needs to be renewed. If you don't answer, it can stop even if you still qualify." },
  { id: "food", name: "Food assistance (SNAP / EBT)", words: ["snap", "food stamps", "ebt", "food assistance", "calfresh", "recertification", "interim report", "wic", "beneficios de alimentos", "cupones de alimentos", "asistencia alimentaria", "recertificación"], strong: ["snap", "food stamps", "ebt", "calfresh", "foodshare", "food assistance", "supplemental nutrition assistance program", "beneficios de alimentos", "cupones de alimentos"],
    plain: "This is about your food benefits (SNAP/EBT)." },
  { id: "unemployment", name: "Unemployment benefits", words: ["unemployment", "ui claim", "weekly claim", "claimant", "overpayment", "work search", "desempleo", "seguro de desempleo", "sobrepago"], strong: ["unemployment", "ui claim", "desempleo"],
    plain: "This is about your unemployment benefits." },
  { id: "social-security", name: "Social Security / SSI", words: ["social security administration", "ssi", "supplemental security income", "ssdi", "disability benefits", "ssa", "seguro social", "administración del seguro social", "seguridad de ingreso suplementario"], strong: ["social security administration", "ssi", "ssdi", "supplemental security income", "administración del seguro social"],
    plain: "This is from Social Security about your benefits." },
  { id: "tax", name: "Tax notice", words: ["internal revenue service", "irs", "tax return", "department of revenue", "tax year", "balance due", "cp2000", "notice cp", "impuestos", "declaración de impuestos", "servicio de impuestos internos", "año tributario"], strong: ["internal revenue service", "irs", "cp2000", "department of revenue", "servicio de impuestos internos"],
    plain: "This is about your taxes." },
  { id: "utility", name: "Utility bill or shut-off notice", words: ["disconnect", "disconnection", "shut off", "shutoff", "service termination", "utility", "electric", "gas service", "water service", "past due balance", "desconexión", "corte del servicio", "suspensión del servicio", "electricidad", "servicio de agua", "servicio de gas"], strong: ["disconnection notice", "shut off", "shutoff", "aviso de desconexión"],
    plain: "This is about a utility (power, gas or water) and may be a shut-off warning." },
  { id: "housing", name: "Housing / eviction notice", words: ["eviction", "notice to quit", "notice to vacate", "landlord", "lease", "unlawful detainer", "pay or quit", "rent", "desalojo", "arrendador", "propietario", "contrato de arrendamiento", "alquiler", "aviso de desalojo"], strong: ["eviction", "notice to quit", "pay or quit", "unlawful detainer", "notice to vacate", "desalojo"],
    plain: "This is about your home or rent. Eviction notices have short deadlines; free legal help often exists." },
  { id: "debt", name: "Debt collection", words: ["debt collector", "collection agency", "validation notice", "this is an attempt to collect a debt", "creditor", "dispute the debt", "cobrador de deudas", "cobro de deudas", "agencia de cobranza", "disputar la deuda", "acreedor"], strong: ["debt collector", "this is an attempt to collect a debt", "cobrador de deudas"],
    plain: "A company says you owe money. You have the right to ask them to prove the debt." },
  { id: "court", name: "Court paper", words: ["summons", "court", "plaintiff", "defendant", "docket", "court hearing", "jury", "tribunal", "corte", "demanda", "citación", "demandante", "demandado"], strong: ["summons", "plaintiff", "defendant", "docket", "demandante", "demandado", "citación"],
    plain: "This is a court paper. Court deadlines are strict." },
  { id: "medical-bill", name: "Medical bill / insurance", words: ["explanation of benefits", "this is not a bill", "patient responsibility", "claim denied", "prior authorization", "provider", "explicación de beneficios", "esto no es una factura", "reclamo denegado"], strong: ["explanation of benefits", "this is not a bill", "explicación de beneficios"],
    plain: "This is about a medical bill or health insurance claim." },
  { id: "toll-dmv", name: "Toll or DMV message", words: ["toll", "e-zpass", "ezpass", "sunpass", "fastrak", "unpaid toll", "dmv", "motor vehicle", "license suspension", "peaje", "peajes", "multa", "vehículo", "licencia de conducir"], strong: ["e-zpass", "ezpass", "sunpass", "fastrak", "unpaid toll", "peaje"],
    plain: "This is about tolls or a vehicle. Texts like this are very often scams." },
];

export function classify(text) {
  const t = text.toLowerCase();
  const has = (w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t);
  const scores = KINDS.map((k) => {
    // Program names ("SNAP", "Medicaid", "FoodShare") count 3; everyday words ("rent", "renewal") count 1.
    const strong = (k.strong || []).filter(has);
    const hits = [...new Set([...strong, ...k.words.filter(has)])];
    return { ...k, hits, score: hits.length + 2 * strong.length };
  }).filter((k) => k.score > 0).sort((a, b) => b.score - a.score);
  return scores.length ? { id: scores[0].id, name: scores[0].name, plain: scores[0].plain, because: scores[0].hits, others: scores.slice(1, 3).map((k) => k.id) } : { id: "unknown", name: "Letter or message", plain: "", because: [], others: [] };
}
