import type {
  DoseSchedule,
  DrugRecord,
  FoodRelation,
  FrequencyCode,
  RxReadItem,
} from "./types";

/**
 * Indian clinical shorthand → structured schedule.
 *
 *   1-0-1  morning-afternoon-night counts      OD  once daily (morning)
 *   BD     twice daily (1-0-1)                 TDS three times daily (1-1-1)
 *   QID    four times daily                    HS  at bedtime (0-0-1)
 *   SOS    only when needed                    STAT once, immediately
 *   AC     before food   PC after food         x 7 days / x 1 month / x 2 wk
 */

export const PATTERN_OPTIONS = [
  "1-0-0",
  "0-1-0",
  "0-0-1",
  "1-1-0",
  "1-0-1",
  "0-1-1",
  "1-1-1",
] as const;

const FRACTIONS: Record<string, number> = { "½": 0.5, "1/2": 0.5, "¼": 0.25, "¾": 0.75 };

function parseCount(token: string): number {
  const t = token.trim();
  if (t in FRACTIONS) return FRACTIONS[t];
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

export function parsePattern(text: string | null | undefined): [number, number, number] | null {
  if (!text) return null;
  const m = text.match(/(½|¼|¾|1\/2|\d(?:\.\d)?)\s*[-–—]\s*(½|¼|¾|1\/2|\d(?:\.\d)?)\s*[-–—]\s*(½|¼|¾|1\/2|\d(?:\.\d)?)/);
  if (!m) return null;
  return [parseCount(m[1]), parseCount(m[2]), parseCount(m[3])];
}

export function parseFrequencyCode(text: string | null | undefined): FrequencyCode | null {
  if (!text) return null;
  const t = ` ${text.toUpperCase().replace(/[.]/g, "")} `;
  if (/\b(SOS|PRN|AS NEEDED|IF NEEDED|WHEN REQUIRED)\b/.test(t)) return "SOS";
  if (/\bSTAT\b/.test(t)) return "STAT";
  if (/\b(QID|QDS|4 TIMES)\b/.test(t)) return "QID";
  if (/\b(TDS|TID|THRICE|3 TIMES)\b/.test(t)) return "TDS";
  if (/\b(BD|BID|TWICE|2 TIMES)\b/.test(t)) return "BD";
  if (/\b(HS|BEDTIME|AT NIGHT)\b/.test(t)) return "HS";
  if (/\b(OD|ONCE|QD|DAILY)\b/.test(t)) return "OD";
  return null;
}

export function parseFood(text: string | null | undefined): FoodRelation | null {
  if (!text) return null;
  const t = text.toUpperCase();
  if (/EMPTY\s*STOMACH|KHALI PET/.test(t)) return "empty";
  if (/\bAC\b|BEFORE\s+(FOOD|MEAL|BREAKFAST|LUNCH|DINNER)|\bBBF\b/.test(t)) return "before";
  if (/\bPC\b|AFTER\s+(FOOD|MEAL|BREAKFAST|LUNCH|DINNER)/.test(t)) return "after";
  if (/WITH\s+(FOOD|MEAL)/.test(t)) return "with";
  return null;
}

export function parseDurationDays(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const m = t.match(/(\d+(?:\.\d+)?)\s*(d|day|days|dys|w|wk|wks|week|weeks|m|mo|mon|month|months)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2];
  if (unit.startsWith("w")) return Math.round(n * 7);
  if (unit.startsWith("m")) return Math.round(n * 30);
  return Math.round(n);
}

function scheduleFromCode(code: FrequencyCode | null): [number, number, number] | null {
  switch (code) {
    case "OD":
      return [1, 0, 0];
    case "BD":
      return [1, 0, 1];
    case "TDS":
      return [1, 1, 1];
    case "QID":
      // Four doses squeezed into three display slots: the extra dose goes to "night".
      return [1, 1, 2];
    case "HS":
      return [0, 0, 1];
    case "STAT":
      return [1, 0, 0];
    default:
      return null;
  }
}

export const EMPTY_SCHEDULE: DoseSchedule = {
  morning: 0,
  afternoon: 0,
  night: 0,
  asNeeded: false,
  maxPerDay: null,
  food: "any",
  bedtime: false,
  durationDays: null,
};

/** Build a schedule from one AI / manual prescription read. */
export function scheduleFromRead(item: RxReadItem): DoseSchedule {
  const pattern =
    parsePattern(item.pattern ?? undefined) ??
    scheduleFromCode(item.frequencyCode ?? null) ??
    parsePattern(item.rawText) ??
    scheduleFromCode(parseFrequencyCode(item.rawText));
  const sos = Boolean(item.sos) || item.frequencyCode === "SOS" || parseFrequencyCode(item.rawText) === "SOS";
  const food = item.food ?? parseFood(item.rawText) ?? "any";
  const bedtime =
    item.frequencyCode === "HS" || /\bHS\b|bedtime/i.test(item.rawText ?? "") ;
  return {
    morning: sos ? 0 : pattern?.[0] ?? 0,
    afternoon: sos ? 0 : pattern?.[1] ?? 0,
    night: sos ? 0 : pattern?.[2] ?? 0,
    asNeeded: sos,
    maxPerDay: item.maxPerDay ?? null,
    food,
    bedtime,
    durationDays: item.durationDays ?? parseDurationDays(item.rawText),
    amountPerIntake: item.amountPerIntake ?? undefined,
  };
}

export function dosesPerDay(s: DoseSchedule): number {
  return s.morning + s.afternoon + s.night;
}

/** Number of units needed for the full course, or null when it cannot be computed. */
/** ml of syrup the whole course needs, or null when the ml per dose is not known. */
export function syrupMlNeeded(s: DoseSchedule): number | null {
  if (s.asNeeded || !s.durationDays || !s.amountPerIntake) return null;
  const perDay = dosesPerDay(s);
  return perDay > 0 ? perDay * s.amountPerIntake * s.durationDays : null;
}

/**
 * Units the course needs, in the unit the pharmacy bills: tablets/capsules,
 * or bottles for a syrup (from ml per dose and the bottle size).
 */
export function expectedQuantity(s: DoseSchedule, drug?: DrugRecord): number | null {
  if (drug?.form === "inhaler") return null;
  if (drug?.form === "syrup") {
    const ml = syrupMlNeeded(s);
    return ml != null && drug.packSize > 0 ? Math.ceil(ml / drug.packSize) : null;
  }
  if (s.asNeeded) return null;
  if (!s.durationDays) return null;
  const perDay = dosesPerDay(s);
  if (perDay <= 0) return null;
  return Math.ceil(perDay * s.durationDays);
}

/** First day on which the patient will NOT have enough, or null. */
export function runsOutOnDay(s: DoseSchedule, billed: number | null, drug?: DrugRecord): number | null {
  const needed = expectedQuantity(s, drug);
  if (needed == null || billed == null || billed >= needed) return null;
  const perDay = dosesPerDay(s);
  if (drug?.form === "syrup" && s.amountPerIntake) {
    return Math.floor((billed * drug.packSize) / (perDay * s.amountPerIntake)) + 1;
  }
  return Math.floor(billed / perDay) + 1;
}

export function patternString(s: DoseSchedule): string {
  if (s.asNeeded) return "SOS";
  const f = (n: number) => (n === 0.5 ? "½" : String(n));
  return `${f(s.morning)}-${f(s.afternoon)}-${f(s.night)}`;
}

export function describeScheduleEn(s: DoseSchedule): string {
  const parts: string[] = [];
  parts.push(s.asNeeded ? `only when needed${s.maxPerDay ? ` (max ${s.maxPerDay}/day)` : ""}` : patternString(s));
  const food: Record<FoodRelation, string> = {
    before: "before food",
    after: "after food",
    with: "with food",
    empty: "on an empty stomach",
    any: "",
  };
  if (food[s.food]) parts.push(food[s.food]);
  if (s.bedtime) parts.push("at bedtime");
  parts.push(s.durationDays ? `for ${s.durationDays} days` : s.asNeeded ? "" : "until reviewed");
  return parts.filter(Boolean).join(", ");
}
