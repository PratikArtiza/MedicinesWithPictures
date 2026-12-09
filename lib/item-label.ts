import { localRegistry, type DrugRegistry } from "./registry";
import type { DoseUnit, ReconciledItem } from "./types";

/**
 * A readable name and dose unit for every item, including medicines that are
 * not in the local registry. Unknown medicines must still appear on the
 * patient's sheet — silently dropping one is a safety risk.
 */

const FORM_UNIT: Array<[RegExp, DoseUnit]> = [
  [/^(TAB|TABS|TABLET|TABLETS)$/i, "tablet"],
  [/^(CAP|CAPS|CAPSULE|CAPSULES)$/i, "capsule"],
  [/^(SYP|SYR|SYRUP|SUSP|SUSPENSION|SOL|DROPS?)$/i, "ml"],
  [/^(INH|INHALER|ROTACAP|ROTACAPS|MDI)$/i, "puff"],
];
const DROP = /^(IP|BP|USP|GR|ER|SR)$/i;
const PRICE = /^\d+\.\d{1,2}$/;
const EXPIRY = /^\d{1,2}[/-]\d{2,4}$/;
const BATCH = /^[A-Z]{1,4}\d{3,}[A-Z0-9]*$/i;
const INT = /^\d+$/;

function titleToken(tok: string): string {
  if (/\d/.test(tok)) return tok.toLowerCase();
  return tok
    .split("-")
    .map((p) => (p.length <= 2 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1).toLowerCase()))
    .join("-");
}

export interface BillName {
  name: string;
  unit: DoseUnit | null;
  /** Batch and expiry printed on the bill row: the same ones as on the strip the patient holds. */
  batch?: string;
  expiry?: string;
}

/** "2  NEXITO 10 TAB  AB1234 09/27  10  9.00  90.00" → { name: "Nexito 10", unit: "tablet", batch: "AB1234", expiry: "09/27" } */
export function cleanBillName(raw: string): BillName {
  const s = raw
    .trim()
    .replace(/^\d{1,3}[.)]?\s+/, "")
    .replace(/^\[?\d{2,5}\]\s*/, "");
  let tokens = s.split(/\s+/).filter(Boolean);
  const expiry = tokens.find((t, i) => i > 0 && EXPIRY.test(t));
  let batch: string | undefined;
  const cut = tokens.findIndex((t, i) => i > 0 && (PRICE.test(t) || EXPIRY.test(t)));
  if (cut > 0) tokens = tokens.slice(0, cut);
  if (tokens.length > 1 && INT.test(tokens[tokens.length - 1])) tokens.pop(); // quantity column
  if (tokens.length > 1 && BATCH.test(tokens[tokens.length - 1])) batch = tokens.pop(); // batch column

  let unit: DoseUnit | null = null;
  const kept: string[] = [];
  for (const tok of tokens) {
    const form = FORM_UNIT.find(([re]) => re.test(tok));
    if (form) {
      unit ??= form[1];
      continue;
    }
    if (DROP.test(tok)) continue;
    kept.push(titleToken(tok));
  }
  return { name: kept.join(" ") || raw.trim(), unit, ...(batch ? { batch } : {}), ...(expiry ? { expiry } : {}) };
}

export function itemLabel(item: ReconciledItem, registry: DrugRegistry = localRegistry): BillName & { known: boolean } {
  const drug = registry.get(item.drugId);
  const fromBill = item.dispensed?.raw ? cleanBillName(item.dispensed.raw) : null;
  const lot = { ...(fromBill?.batch ? { batch: fromBill.batch } : {}), ...(fromBill?.expiry ? { expiry: fromBill.expiry } : {}) };
  if (drug) return { name: drug.brand, unit: drug.doseUnit, ...lot, known: true };
  if (fromBill) return { ...fromBill, known: false };
  const read = item.prescribed?.brandRead?.trim() ?? "";
  return { ...cleanBillName(read), name: read ? cleanBillName(read).name : "", known: false };
}
