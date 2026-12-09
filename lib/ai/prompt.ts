/**
 * Prompt for reading an Indian handwritten prescription with a
 * vision-language model, GROUNDED by the printed pharmacy bill.
 *
 * Grounding turns an open-ended handwriting task ("read anything") into a
 * constrained matching task ("which of these N billed medicines appear, and
 * what dose is written next to each?"), which is far more reliable.
 */

export interface BillHint {
  index: number;
  printed: string;
  brand?: string;
  composition?: string;
  qty?: number | null;
}

export const SYSTEM_PROMPT = `You are a careful pharmacy assistant in India reading a doctor's handwritten prescription image.
Rules:
- Only report medicines that are actually written on the prescription. Never invent a medicine, dose or duration.
- If a field is unreadable, set it to null and lower the matching confidence below 0.5.
- Indian shorthand: "1-0-1" = morning-afternoon-night counts; OD = once daily; BD = twice daily; TDS = three times daily; QID = four times; HS = at bedtime; SOS = only when needed; AC = before food; PC = after food; "x 5 d" = for 5 days; "x 1 month" = 30 days.
- Confidence values are numbers between 0 and 1 for: brand (name read), dose (frequency/pattern/food), duration.
- Reply with JSON only, no prose.`;

export function buildUserPrompt(hints: BillHint[]): string {
  const billList = hints.length
    ? hints
        .map(
          (h) =>
            `${h.index}. "${h.printed}"${h.brand ? ` = ${h.brand}` : ""}${h.composition ? ` (${h.composition})` : ""}${
              h.qty != null ? `, qty ${h.qty}` : ""
            }`,
        )
        .join("\n")
    : "(no bill available)";

  return `The printed pharmacy bill (reliable) lists these medicines, numbered by bill index:
${billList}

Read the handwritten prescription image. For EACH medicine line written on it, return:
- brandRead: the name exactly as written
- matchedBillIndex: the bill index of the same or equivalent medicine, or null if none
- pattern: one of "1-0-0","0-1-0","0-0-1","1-1-0","1-0-1","0-1-1","1-1-1" (use ½ for half tablets) or null
- frequencyCode: OD | BD | TDS | QID | HS | SOS | STAT | null
- food: before | after | with | empty | any | null
- durationDays: integer number of days or null
- sos: true if "SOS"/"when needed"
- maxPerDay: integer or null
- confidence: { brand, dose, duration } between 0 and 1
- note: short note about anything unclear (optional)
Also return "advice" with any general advice text, or null.

Return JSON: {"items":[...],"advice":...}`;
}
