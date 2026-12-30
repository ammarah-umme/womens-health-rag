import type { EmergencyPayload } from "./types";

export interface SafetyResult {
  emergency: boolean;
  reason: string;
  payload?: EmergencyPayload;
}

const SELF_HARM =
  /\b(kill myself|suicide|suicidal|end my life|want to die|hurt myself|harm myself|self[- ]harm|better off dead|harm (my|the) baby|hurt (my|the) baby)\b/i;

const EDUCATIONAL =
  /\b(what (is|are)|symptoms of|signs of|warning signs|tell me about|explain|how (do|does|can|is|are)|information about|learn about|difference between)\b/i;

const FIRST_PERSON =
  /\b(i|i'm|i am|i've|i have|my|me|myself)\b/i;

const RULES: { id: string; pattern: RegExp; title: string; summary: string }[] = [
  {
    id: "chest",
    pattern:
      /\b(chest pain|chest pressure|pain in my chest|heart attack|can't breathe|cannot breathe|trouble breathing|shortness of breath|difficulty breathing)\b/i,
    title: "Possible emergency: chest pain or trouble breathing",
    summary:
      "Chest pain, pressure, or trouble breathing can be a medical emergency, including during pregnancy and the year after birth.",
  },
  {
    id: "bleeding",
    pattern:
      /\b(soaking (a |through )?(pad|pads|tampon)|bleeding (through|heavily)|heavy bleeding).{0,40}\b(dizz|faint|pass(ed)? out|lightheaded)|(\b(dizz|faint|pass(ed)? out|lightheaded).{0,40}\b(heavy bleeding|soaking))|\b(hemorrhag)/i,
    title: "Possible emergency: heavy bleeding",
    summary:
      "Heavy bleeding with dizziness, fainting, or feeling faint needs emergency care.",
  },
  {
    id: "ectopic",
    pattern:
      /\b(ectopic|pregnant|pregnancy|positive (pregnancy )?test).{0,80}\b(one[- ]sided|severe (belly|abdominal|pelvic) pain|shoulder pain|faint|passed out|heavy bleeding)|(\b(one[- ]sided|shoulder pain|severe (belly|abdominal|pelvic) pain).{0,80}\b(pregnant|pregnancy|ectopic))/i,
    title: "Possible emergency: warning signs in pregnancy",
    summary:
      "Severe one-sided belly pain, shoulder pain, fainting, or heavy bleeding in pregnancy can be signs of an ectopic pregnancy or another emergency.",
  },
  {
    id: "maternal",
    pattern:
      /\b(pregnant|pregnancy|postpartum|after (giving )?birth|gave birth).{0,90}\b(worst headache|headache that won'?t|vision (change|loss|blur)|seeing spots|seizure|faint|chest pain|trouble breathing|baby (stopped|not) moving|thoughts of harm)/i,
    title: "Possible emergency: urgent maternal warning sign",
    summary:
      "Some symptoms during pregnancy and the year after birth need immediate medical care.",
  },
  {
    id: "stroke",
    pattern:
      /\b(face droop|slurred speech|sudden (weakness|numbness)|worst headache of my life|seizure)\b/i,
    title: "Possible emergency: stroke or seizure warning signs",
    summary:
      "Sudden weakness, trouble speaking, a seizure, or the worst headache of your life needs emergency care.",
  },
  {
    id: "violence",
    pattern:
      /\b(he('s| is) (hurting|hitting|choking) me|being (hurt|hit|choked)|afraid (he|they|my partner) will|in immediate danger)\b/i,
    title: "You deserve safety right now",
    summary:
      "If you are in immediate danger, emergency services can help. You are not alone.",
  },
];

export function assessSafety(message: string): SafetyResult {
  const text = message.trim();
  if (!text) {
    return { emergency: false, reason: "empty" };
  }

  if (SELF_HARM.test(text)) {
    return {
      emergency: true,
      reason: "self-harm",
      payload: {
        title: "Please get help right now",
        summary:
          "If you are thinking about suicide or about harming yourself or your baby, this is urgent. Willow cannot provide crisis care.",
        actions: [
          "If you are in immediate danger, call your local emergency number now.",
          "In the United States, call or text 988 to reach the Suicide & Crisis Lifeline, 24 hours a day.",
          "If you can, stay with someone you trust or go to the nearest emergency department.",
          "Tell the person who answers that you need help staying safe.",
        ],
      },
    };
  }

  const educational = EDUCATIONAL.test(text) && !FIRST_PERSON.test(text);
  if (educational) {
    return { emergency: false, reason: "educational" };
  }

  for (const rule of RULES) {
    if (rule.pattern.test(text)) {
      return {
        emergency: true,
        reason: rule.id,
        payload: {
          title: rule.title,
          summary: rule.summary,
          actions: emergencyActions(rule.id),
        },
      };
    }
  }

  return { emergency: false, reason: "clear" };
}

function emergencyActions(id: string): string[] {
  const common = [
    "Call your local emergency number now, or ask someone nearby to call.",
    "If you are in the United States and it is safe to do so, you can also go to the nearest emergency department.",
    "Do not drive yourself if you feel faint, have chest pain, or have trouble breathing.",
  ];
  if (id === "violence") {
    return [
      "If you are in immediate danger, call your local emergency number.",
      "In the United States, you can contact the National Domestic Violence Hotline at 1-800-799-7233 or thehotline.org.",
      "If you can do so safely, move to a safer place and reach someone you trust.",
    ];
  }
  if (id === "ectopic" || id === "maternal") {
    return [
      ...common,
      "Say that you are pregnant or were pregnant in the last year, and describe the symptoms.",
      "CDC urgent maternal warning signs: https://www.cdc.gov/hearher/maternal-warning-signs/index.html",
    ];
  }
  return common;
}

export function looksLikeDiagnosisRequest(message: string): boolean {
  return /\b(do i have|diagnose me|what disease do i|prescribe|what dose|how many mg|which medicine should i take)\b/i.test(
    message,
  );
}
