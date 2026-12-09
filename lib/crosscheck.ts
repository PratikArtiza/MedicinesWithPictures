import { bestMatch, MATCH_PROBABLE, similarity } from "./fuzzy";
import { cleanBillName } from "./item-label";
import {
  dosesPerDay,
  EMPTY_SCHEDULE,
  expectedQuantity,
  syrupMlNeeded,
  runsOutOnDay,
  scheduleFromRead,
} from "./dosage";
import { canonicalIngredient, compareDrugs, localRegistry, type DrugRegistry } from "./registry";
import type {
  BillLine,
  DoseSchedule,
  DrugRecord,
  Flag,
  FlagCode,
  ReconciledItem,
  RxReadResult,
  Severity,
} from "./types";

/**
 * Receipt-assisted cross-check.
 *
 * The printed bill tells us WHAT the patient is holding (reliable).
 * The handwritten prescription tells us HOW to take it (less reliable).
 * Pairing the two lets us catch quantity gaps, strength mismatches,
 * substitutions and low-confidence reads before the patient leaves.
 */

const SEVERITY_RANK: Record<Severity, number> = { ok: 0, info: 1, warning: 2, danger: 3 };
export const LOW_CONFIDENCE = 0.75;

const RECOMPUTED: FlagCode[] = [
  "QTY_OK",
  "QTY_SHORT",
  "QTY_EXTRA",
  "QTY_NOT_CHECKED",
  "MANUAL_ENTRY",
  "INTERACTION_SPACING_OK",
  "INTERACTION_SPACING_RISK",
];

export function worstSeverity(flags: Flag[]): Severity {
  return flags.reduce<Severity>(
    (acc, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[acc] ? f.severity : acc),
    "ok",
  );
}

function unitWord(drug: DrugRecord | undefined, n: number): string {
  if (drug?.form === "syrup") return n === 1 ? "bottle" : "bottles";
  const u = drug?.doseUnit ?? "tablet";
  if (u === "ml") return "ml";
  return n === 1 ? u : `${u}s`;
}

/** "(75 ml needed, 100 ml per bottle)" for syrups; empty otherwise. */
function syrupDetail(drug: DrugRecord | undefined, s: DoseSchedule): string {
  if (drug?.form !== "syrup") return "";
  const ml = syrupMlNeeded(s);
  return ml != null ? ` (${ml} ml needed, ${drug.packSize} ml per bottle)` : "";
}

export interface ReconcileSummary {
  brandedCostInr: number;
  actualCostInr: number;
  savingsInr: number;
  genericSubstitutions: number;
}

export interface ReconcileResult {
  items: ReconciledItem[];
  summary: ReconcileSummary;
}

function relationFlag(prescribed: DrugRecord, dispensed: DrugRecord): Flag | null {
  const rel = compareDrugs(prescribed, dispensed);
  switch (rel) {
    case "same-product":
      return null;
    case "equivalent":
      return dispensed.isJanAushadhi
        ? {
            code: "GENERIC_EQUIVALENT",
            severity: "ok",
            message: `Jan Aushadhi generic (code ${dispensed.janAushadhi?.code}) — same salt, strength and release as prescribed ${prescribed.brand}.`,
          }
        : {
            code: "BRAND_EQUIVALENT",
            severity: "info",
            message: `Pharmacy gave ${dispensed.brand} instead of ${prescribed.brand} — same salt and strength.`,
          };
    case "strength-differs":
      return {
        code: "STRENGTH_MISMATCH",
        severity: "danger",
        message: `Strength differs: prescribed ${prescribed.brand}, bill shows ${dispensed.brand}. Check with the pharmacist before taking.`,
      };
    case "different":
      return {
        code: "DIFFERENT_MEDICINE",
        severity: "danger",
        message: `Bill shows ${dispensed.brand}, which is a different medicine from the prescribed ${prescribed.brand}.`,
      };
  }
}

/** Accept an AI pairing hint only when it cannot join two different medicines. */
function hintIsCompatible(
  brandRead: string,
  prescribed: DrugRecord | null | undefined,
  hinted: BillLine,
  registry: DrugRegistry,
): boolean {
  const billed = registry.get(hinted.drugId);
  // Prescription unreadable: rely on the bill (the item is flagged UNMATCHED_NAME for confirmation).
  if (!prescribed) return true;
  // Both known: compatible pairs were already found above, so this hint points elsewhere.
  if (billed) return compareDrugs(prescribed, billed) !== "different";
  // Prescription known, bill line unrecognised: the names themselves must agree.
  const billName = cleanBillName(hinted.raw).name;
  return Math.max(similarity(billName, prescribed.brand), similarity(billName, brandRead)) >= MATCH_PROBABLE;
}

export function reconcile(
  bill: BillLine[],
  rx: RxReadResult,
  registry: DrugRegistry = localRegistry,
): ReconcileResult {
  const drugs = registry.all();
  const billedIds = bill.map((b) => b.drugId).filter((x): x is string => Boolean(x));
  const pairedBill = new Set<number>();
  const items: ReconciledItem[] = [];

  rx.items.forEach((read, i) => {
    const match = bestMatch(read.brandRead, drugs, { preferIds: billedIds });
    const prescribed = match.drug;
    const flags: Flag[] = [];

    // ---- pair with a bill line (exact product > equivalent > same ingredients > AI hint)
    let billLine: BillLine | undefined;
    if (prescribed) {
      const candidates = bill.filter((b) => !pairedBill.has(b.index) && b.drugId);
      const rank = (b: BillLine) => {
        const d = registry.get(b.drugId)!;
        const rel = compareDrugs(prescribed, d);
        return rel === "same-product" ? 0 : rel === "equivalent" ? 1 : rel === "strength-differs" ? 2 : 9;
      };
      billLine = candidates
        .map((b) => ({ b, r: rank(b) }))
        .filter((x) => x.r < 9)
        .sort((x, y) => x.r - y.r)[0]?.b;
    }
    if (!billLine && read.matchedBillIndex != null) {
      // The reader's "this is bill line N" hint is only a hint. Never let it pair
      // two different medicines (e.g. a stale or wrong hint pairing Atorva with
      // an unrecognised antidepressant line): the sheet would then show the
      // wrong medicine and drop the one the patient actually holds.
      const hinted = bill.find((b) => b.index === read.matchedBillIndex);
      if (hinted && !pairedBill.has(hinted.index) && hintIsCompatible(read.brandRead, prescribed, hinted, registry)) {
        billLine = hinted;
      }
    }
    if (billLine) pairedBill.add(billLine.index);

    const dispensed = billLine ? registry.get(billLine.drugId) : undefined;

    if (!prescribed) {
      flags.push({
        code: "UNMATCHED_NAME",
        severity: "warning",
        message: `Could not confidently identify "${read.brandRead}" in the drug registry${
          dispensed ? ` — relying on the bill (${dispensed.brand})` : ""
        }.`,
      });
    }
    if (prescribed && dispensed) {
      const rel = relationFlag(prescribed, dispensed);
      if (rel) flags.push(rel);
    }
    if (prescribed && match.lookAlike) {
      const confirmedByBill = dispensed && compareDrugs(prescribed, dispensed) !== "different";
      flags.push({
        code: "LOOK_ALIKE_NAME",
        severity: confirmedByBill ? "info" : "warning",
        message: `"${read.brandRead}" looks similar to ${match.lookAlike.brand} (a different medicine).${
          confirmedByBill ? " The bill confirms the prescribed one." : ""
        }`,
      });
    }
    const minConf = Math.min(read.confidence.brand, read.confidence.dose, read.confidence.duration);
    if (minConf < LOW_CONFIDENCE) {
      flags.push({
        code: "LOW_CONFIDENCE_READ",
        severity: "warning",
        message: `Handwriting read with low confidence (${Math.round(minConf * 100)}%)${
          read.note ? `: ${read.note}` : ""
        }. Please confirm.`,
      });
    }
    if (!billLine) {
      flags.push({
        code: "NOT_BILLED",
        severity: "warning",
        message: "Prescribed but not on the pharmacy bill — was it bought elsewhere or missed?",
      });
    }

    const schedule = scheduleFromRead(read);
    items.push({
      key: `rx-${i}`,
      prescribed: { brandRead: read.brandRead, drugId: prescribed?.id ?? null, matchScore: match.score },
      dispensed: billLine ? { billIndex: billLine.index, drugId: billLine.drugId, raw: billLine.raw } : null,
      drugId: dispensed?.id ?? prescribed?.id ?? null,
      schedule,
      billedQty: billLine?.qty ?? null,
      expectedQty: null,
      runsOutOnDay: null,
      flags,
      status: "ok",
      needsConfirmation: false,
      confirmed: false,
    });
  });

  // ---- bill lines nobody prescribed
  for (const b of bill) {
    if (pairedBill.has(b.index)) continue;
    const d = registry.get(b.drugId);
    const flags: Flag[] = [
      {
        code: "NOT_PRESCRIBED",
        severity: "warning",
        message: d
          ? `${d.brand} is on the bill but was not found on the prescription — confirm with the pharmacist.`
          : `Unrecognised bill line "${b.raw}" — confirm with the pharmacist.`,
      },
    ];
    if (b.lookAlikeId) {
      const la = registry.get(b.lookAlikeId);
      flags.push({
        code: "LOOK_ALIKE_NAME",
        severity: "warning",
        message: `Bill text is close to two different medicines (${d?.brand} / ${la?.brand}).`,
      });
    }
    items.push({
      key: `bill-${b.index}`,
      prescribed: null,
      dispensed: { billIndex: b.index, drugId: b.drugId, raw: b.raw },
      drugId: b.drugId,
      schedule: { ...EMPTY_SCHEDULE },
      billedQty: b.qty,
      expectedQty: null,
      runsOutOnDay: null,
      flags,
      status: "ok",
      needsConfirmation: false,
      confirmed: false,
    });
  }

  const finalized = finalizeItems(items, registry);
  return { items: finalized, summary: summarize(finalized, registry) };
}

/**
 * "Without AI" path: no prescription read is available, so every billed
 * medicine becomes an item whose dose the user (or pharmacist) enters.
 */
export function reconcileBillOnly(
  bill: BillLine[],
  registry: DrugRegistry = localRegistry,
): ReconcileResult {
  const items: ReconciledItem[] = bill.map((b) => {
    const flags: Flag[] = [];
    if (!b.drugId) {
      flags.push({
        code: "UNMATCHED_NAME",
        severity: "warning",
        message: `Could not identify bill line "${b.raw}" in the drug registry.`,
      });
    } else if (b.lookAlikeId) {
      const la = registry.get(b.lookAlikeId);
      flags.push({
        code: "LOOK_ALIKE_NAME",
        severity: "warning",
        message: `Bill text is close to two different medicines (${registry.get(b.drugId)?.brand} / ${la?.brand}).`,
      });
    }
    return {
      key: `bill-${b.index}`,
      prescribed: null,
      dispensed: { billIndex: b.index, drugId: b.drugId, raw: b.raw },
      drugId: b.drugId,
      schedule: { ...EMPTY_SCHEDULE },
      billedQty: b.qty,
      expectedQty: null,
      runsOutOnDay: null,
      flags,
      status: "ok",
      needsConfirmation: false,
      confirmed: false,
    };
  });
  const finalized = finalizeItems(items, registry);
  return { items: finalized, summary: summarize(finalized, registry) };
}

/** Recompute quantity, interaction and status fields — call after any schedule edit. */
export function finalizeItems(
  items: ReconciledItem[],
  registry: DrugRegistry = localRegistry,
): ReconciledItem[] {
  const updated = items.map((item) => {
    const drug = registry.get(item.drugId);
    const flags = item.flags.filter((f) => !RECOMPUTED.includes(f.code));
    const s = item.schedule;
    const perDay = dosesPerDay(s);
    const expected = expectedQuantity(s, drug);
    const runsOut = runsOutOnDay(s, item.billedQty, drug);
    const salt = drug ? registry.salt(drug.saltId) : undefined;

    if (!s.asNeeded && perDay === 0) {
      flags.push({
        code: "MANUAL_ENTRY",
        severity: "warning",
        message: "How to take this medicine is not known yet — please enter the dose.",
      });
    } else if (expected == null) {
      const why =
        drug?.form === "inhaler"
          ? "Inhaler — quantity is not checked."
          : drug?.form === "syrup" && !s.asNeeded && s.durationDays && !s.amountPerIntake
            ? "Syrup — enter the ml per dose to check the quantity."
            : s.asNeeded
            ? "Only when needed — quantity is not checked."
            : "Duration not written — quantity is not checked.";
      flags.push({ code: "QTY_NOT_CHECKED", severity: "info", message: why });
    } else if (item.billedQty == null) {
      flags.push({ code: "QTY_NOT_CHECKED", severity: "info", message: "Billed quantity not found on the bill." });
    } else if (item.billedQty < expected) {
      flags.push({
        code: "QTY_SHORT",
        severity: salt?.isAntibiotic ? "danger" : "warning",
        message: `Billed ${item.billedQty} ${unitWord(drug, item.billedQty)}, the course needs ${expected}${syrupDetail(drug, s)}. The patient may run out on day ${runsOut}.${
          salt?.isAntibiotic ? " An incomplete antibiotic course is unsafe." : ""
        }`,
      });
    } else if (item.billedQty > expected) {
      flags.push({
        code: "QTY_EXTRA",
        severity: "info",
        message: `Billed ${item.billedQty} ${unitWord(drug, item.billedQty)}, the course needs ${expected}${syrupDetail(drug, s)} — ${item.billedQty - expected} extra (keep for refill or ask the pharmacist).`,
      });
    } else {
      flags.push({
        code: "QTY_OK",
        severity: "ok",
        message: `Quantity matches the course: ${expected} ${unitWord(drug, expected)}${syrupDetail(drug, s)}.`,
      });
    }
    return { ...item, flags, expectedQty: expected, runsOutOnDay: runsOut };
  });

  applyInteractionRules(updated, registry);

  return updated.map((item, i) => {
    const status = worstSeverity(item.flags);
    const needsConfirmation = status === "warning" || status === "danger";
    // A confirmation only covers the exact concerns the user saw. If an edit
    // produces a new or different warning, it must be confirmed again.
    const previous = items[i];
    const stillSameConcerns = concernSignature(previous.flags) === concernSignature(item.flags);
    const confirmed = !needsConfirmation || (previous.confirmed && previous.needsConfirmation && stillSameConcerns);
    return { ...item, status, needsConfirmation, confirmed };
  });
}

function concernSignature(flags: Flag[]): string {
  return flags
    .filter((f) => f.severity === "warning" || f.severity === "danger")
    .map((f) => `${f.code}:${f.message}`)
    .sort()
    .join("|");
}

function ingredientsOf(item: ReconciledItem, registry: DrugRegistry): string[] {
  const d = registry.get(item.drugId);
  return d ? d.components.map((c) => canonicalIngredient(c.name)) : [];
}

function slots(s: DoseSchedule): Set<string> {
  const out = new Set<string>();
  if (s.morning) out.add("morning");
  if (s.afternoon) out.add("afternoon");
  if (s.night) out.add("night");
  return out;
}

/**
 * Example rule set — intentionally small and transparent. A production
 * deployment would source interaction rules from a curated, clinically
 * governed knowledge base.
 */
function applyInteractionRules(items: ReconciledItem[], registry: DrugRegistry) {
  // 1. Levothyroxine needs ~4 h separation from calcium / iron.
  const thyroid = items.find((i) => ingredientsOf(i, registry).includes("levothyroxine"));
  const binders = items.filter((i) =>
    ingredientsOf(i, registry).some((n) => n === "calcium" || n.includes("iron") || n.includes("ferrous")),
  );
  if (thyroid && binders.length) {
    const tSlots = slots(thyroid.schedule);
    for (const b of binders) {
      const clash = [...slots(b.schedule)].some((x) => tSlots.has(x));
      b.flags.push(
        clash
          ? {
              code: "INTERACTION_SPACING_RISK",
              severity: "warning",
              message: "Thyroid tablet and calcium/iron are planned at the same time — keep a 4-hour gap.",
            }
          : {
              code: "INTERACTION_SPACING_OK",
              severity: "ok",
              message: "Thyroid tablet and calcium are at different times of day — 4-hour gap kept.",
            },
      );
    }
  }
  // 2. Duplicate paracetamol from two products.
  const para = items.filter((i) => ingredientsOf(i, registry).includes("paracetamol"));
  if (para.length > 1) {
    for (const p of para) {
      p.flags.push({
        code: "INTERACTION_SPACING_RISK",
        severity: "warning",
        message: "More than one medicine contains paracetamol — the total daily amount could be too high.",
      });
    }
  }
}

export function summarize(items: ReconciledItem[], registry: DrugRegistry = localRegistry): ReconcileSummary {
  let branded = 0;
  let actual = 0;
  let subs = 0;
  for (const item of items) {
    const dispensed = registry.get(item.dispensed?.drugId);
    const prescribed = registry.get(item.prescribed?.drugId);
    if (!dispensed || item.billedQty == null) continue;
    actual += dispensed.mrpPerUnitInr * item.billedQty;
    if (prescribed && dispensed.isJanAushadhi && compareDrugs(prescribed, dispensed) === "equivalent") {
      branded += prescribed.mrpPerUnitInr * item.billedQty;
      subs += 1;
    } else {
      branded += dispensed.mrpPerUnitInr * item.billedQty;
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    brandedCostInr: round(branded),
    actualCostInr: round(actual),
    savingsInr: round(Math.max(0, branded - actual)),
    genericSubstitutions: subs,
  };
}
