import { bestMatch } from "./fuzzy";
import { localRegistry, type DrugRegistry } from "./registry";
import type { BillLine } from "./types";

/**
 * Parses OCR text from a printed Indian pharmacy (GST) bill into item lines.
 *
 * Typical thermal-bill row:
 *   1  AUGMENTIN 625 DUO TAB  AUG5512 08/27  10  22.30  223.00
 *   SN ITEM                   BATCH   EXP   QTY RATE   AMOUNT
 *
 * The parser is deliberately heuristic and tolerant: OCR splits columns
 * unpredictably, so it anchors on the expiry date and on decimal amounts.
 */

const EXPIRY = /^(0[1-9]|1[0-2])[/-](\d{2}|\d{4})$/;
const DECIMAL = /^\d+\.\d{1,2}$/;
const INTEGER = /^\d{1,4}$/;
const BATCH = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9-]{4,12}$/;
const JA_CODE = /\[(\d{1,5})\]/;
const HEADER_HINT = /\b(GSTIN|D\.?\s*L\.?\s*NO|BILL\s*NO|INVOICE|PATIENT|DR\.|REG\.?\s*NO|TOTAL|PH:|MOB|DATE|SN\s+ITEM|BATCH\s+EXP)/i;

export interface ParsedBill {
  lines: BillLine[];
  total: number | null;
}

function tokenize(line: string): string[] {
  return line.trim().split(/\s+/).filter(Boolean);
}

export function parseBillText(text: string, registry: DrugRegistry = localRegistry): ParsedBill {
  const lines: BillLine[] = [];
  let total: number | null = null;
  const drugs = registry.all();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const totalMatch = line.match(/TOTAL[^\d]*(\d+(?:\.\d{1,2})?)\s*$/i);
    if (totalMatch) {
      total = Number(totalMatch[1]);
      continue;
    }

    const tokens = tokenize(line.toUpperCase());
    // Item rows start with a serial number.
    if (tokens.length < 3 || !/^\d{1,3}[.)]?$/.test(tokens[0])) continue;
    if (HEADER_HINT.test(line)) continue;

    const body = tokens.slice(1);
    const expIdx = body.findIndex((t) => EXPIRY.test(t));
    const decimals = body.map((t, i) => (DECIMAL.test(t) ? i : -1)).filter((i) => i >= 0);
    if (expIdx < 0 && decimals.length < 2) continue;

    let qty: number | null = null;
    let rate: number | null = null;
    let amount: number | null = null;
    let batch: string | null = null;
    let expiry: string | null = null;
    let nameEnd = body.length;

    if (expIdx >= 0) {
      expiry = body[expIdx];
      const after = body.slice(expIdx + 1);
      const qtyTok = after.find((t) => INTEGER.test(t));
      qty = qtyTok ? Number(qtyTok) : null;
      const decs = after.filter((t) => DECIMAL.test(t)).map(Number);
      if (decs.length >= 2) {
        rate = decs[decs.length - 2];
        amount = decs[decs.length - 1];
      } else if (decs.length === 1) {
        amount = decs[0];
      }
      nameEnd = expIdx;
      if (expIdx > 0 && BATCH.test(body[expIdx - 1])) {
        batch = body[expIdx - 1];
        nameEnd = expIdx - 1;
      }
    } else {
      // No expiry column: ... QTY RATE AMOUNT at the end.
      amount = Number(body[decimals[decimals.length - 1]]);
      rate = Number(body[decimals[decimals.length - 2]]);
      const qIdx = decimals[decimals.length - 2] - 1;
      if (qIdx >= 0 && INTEGER.test(body[qIdx])) {
        qty = Number(body[qIdx]);
        nameEnd = qIdx;
      } else {
        nameEnd = decimals[decimals.length - 2];
      }
    }

    // Recover quantity from amount / rate when the column was lost.
    if (qty == null && rate && amount) {
      const q = amount / rate;
      if (Math.abs(q - Math.round(q)) < 0.02) qty = Math.round(q);
    }

    const name = body.slice(0, nameEnd).join(" ");
    const jaCode = line.match(JA_CODE)?.[1];
    let drugId: string | null = null;
    let score = 0;
    let lookAlikeId: string | null = null;

    const jaDrug = jaCode ? registry.byJanAushadhiCode(jaCode) : undefined;
    if (jaDrug) {
      drugId = jaDrug.id;
      score = 1;
    } else {
      const m = bestMatch(name, drugs);
      drugId = m.drug?.id ?? null;
      score = m.score;
      lookAlikeId = m.lookAlike?.id ?? null;
    }

    lines.push({
      index: lines.length,
      raw: line,
      drugId,
      matchScore: Math.round(score * 100) / 100,
      lookAlikeId,
      qty,
      batch,
      expiry,
      rate,
      amount,
    });
  }

  return { lines, total };
}
