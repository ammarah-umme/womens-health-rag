export interface CycleInput {
  lastPeriodStart: string;
  cycleLength: number;
  periodLength?: number;
}

export interface CycleResult {
  ok: true;
  lastPeriodStart: string;
  cycleLength: number;
  periodLength: number;
  nextPeriodStart: string;
  estimatedOvulation: string;
  fertileWindowStart: string;
  fertileWindowEnd: string;
  notes: string[];
  source: { title: string; url: string };
}

export interface CycleError {
  ok: false;
  error: string;
}

const SOURCE = {
  title: "Your menstrual cycle",
  url: "https://womenshealth.gov/menstrual-cycle/your-menstrual-cycle",
};

export function estimateCycle(input: CycleInput): CycleResult | CycleError {
  const start = parseDate(input.lastPeriodStart);
  if (!start) {
    return { ok: false, error: "Enter the first day of your last period as a real date." };
  }
  const cycleLength = Number(input.cycleLength);
  if (!Number.isFinite(cycleLength) || cycleLength < 21 || cycleLength > 45) {
    return {
      ok: false,
      error: "Use an average cycle length between 21 and 45 days. Cycles outside that range deserve a conversation with a clinician.",
    };
  }
  const periodLength = input.periodLength == null ? 5 : Number(input.periodLength);
  if (!Number.isFinite(periodLength) || periodLength < 1 || periodLength > 10) {
    return { ok: false, error: "Period length should be between 1 and 10 days for this estimate." };
  }

  const nextPeriod = addDays(start, cycleLength);
  const ovulation = addDays(nextPeriod, -14);
  const fertileStart = addDays(ovulation, -5);
  const fertileEnd = addDays(ovulation, 1);

  return {
    ok: true,
    lastPeriodStart: formatDate(start),
    cycleLength,
    periodLength,
    nextPeriodStart: formatDate(nextPeriod),
    estimatedOvulation: formatDate(ovulation),
    fertileWindowStart: formatDate(fertileStart),
    fertileWindowEnd: formatDate(fertileEnd),
    notes: [
      "This is a calendar estimate, not a diagnosis and not a method of birth control.",
      "Ovulation is estimated as about 14 days before the next period. Real cycles vary, and illness, stress, PCOS, and perimenopause can shift timing.",
      "The Office on Women's Health notes that a typical cycle is often described as 28 days, but a normal cycle can fall in a wider range, and each person is different.",
      "If you are trying to avoid pregnancy, use contraception discussed with a clinician. If you are trying to conceive and have irregular cycles, ask about an evaluation.",
    ],
    source: SOURCE,
  };
}

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(date.getUTCDate() + days);
  return next;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
