const SYNONYMS: Record<string, string[]> = {
  pcos: ["polycystic", "ovary", "syndrome", "pcos"],
  pcod: ["polycystic", "ovary", "syndrome"],
  pms: ["premenstrual", "syndrome", "pms"],
  pmdd: ["premenstrual", "dysphoric", "disorder", "pmdd"],
  hpv: ["hpv", "pap", "cervical", "screening"],
  pap: ["pap", "hpv", "cervical", "screening"],
  iud: ["iud", "intrauterine", "birth", "control"],
  ius: ["ius", "intrauterine", "birth", "control"],
  hrt: ["hormone", "therapy", "menopause"],
  mht: ["hormone", "therapy", "menopause"],
  ivf: ["ivf", "assisted", "reproductive", "infertility"],
  uti: ["urinary", "tract", "infection"],
  bmi: ["weight", "nutrition"],
  sti: ["sexually", "transmitted", "infection"],
  std: ["sexually", "transmitted", "infection"],
  pid: ["pelvic", "inflammatory", "disease"],
  bv: ["vaginosis", "vaginitis"],
  iudinsertion: ["iud"],
  mammogram: ["mammogram", "mammography", "breast", "screening"],
  mammograms: ["mammogram", "mammography", "breast", "screening"],
  period: ["menstruation", "menstrual", "period"],
  periods: ["menstruation", "menstrual", "period"],
  contraception: ["birth", "control", "contraception"],
  "birth control": ["birth", "control", "contraception"],
  menopause: ["menopause", "perimenopause"],
  postpartum: ["postpartum", "after", "birth"],
  "bone density": ["bone", "density", "osteoporosis"],
  osteoporosis: ["osteoporosis", "bone"],
  "hot flash": ["menopause", "hot", "flash"],
  "hot flashes": ["menopause", "hot", "flash"],
  "night sweat": ["menopause"],
  "night sweats": ["menopause"],
  spotting: ["vaginal", "bleeding", "period"],
  "irregular period": ["menstruation", "pcos"],
  "irregular periods": ["menstruation", "pcos"],
  "painful period": ["period", "pain", "menstruation"],
  "painful periods": ["period", "pain"],
  "heavy period": ["period", "bleeding", "menstruation"],
  "heavy periods": ["period", "bleeding"],
  acne: ["pcos", "skin"],
};

export function expandQuery(query: string): string {
  const lower = query.toLowerCase();
  const extras: string[] = [];
  for (const [key, values] of Object.entries(SYNONYMS)) {
    const pattern = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (pattern.test(lower)) extras.push(...values);
  }
  if (extras.length === 0) return query;
  return `${query} ${extras.join(" ")}`;
}

export function rewriteQueries(question: string, history: string[] = []): string[] {
  const prior = history.filter(Boolean).slice(-2).join(" ");
  const combined = prior && question.split(/\s+/).length < 12 ? `${prior} ${question}` : question;
  const expanded = expandQuery(combined);
  const queries = new Set<string>([question.trim(), expanded.trim()]);

  const parts = question
    .split(/\?| and | also | plus /i)
    .map((part) => part.trim())
    .filter((part) => part.split(/\s+/).length >= 3);
  if (parts.length > 1) {
    for (const part of parts.slice(0, 3)) queries.add(expandQuery(part));
  }

  return [...queries].filter(Boolean).slice(0, 4);
}
