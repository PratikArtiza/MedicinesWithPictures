import { bestMatch, similarity } from "./fuzzy";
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

const hasAmounts = (line: string) => {
  const toks = tokenize(line.toUpperCase());
  return toks.some((t) => EXPIRY.test(t)) || toks.filter((t) => DECIMAL.test(t)).length >= 2;
};
const startsWithSerial = (line: string) => /^\s*\d{1,3}[.)]?\s/.test(line);
const lettersBeforeNumbers = (line: string) => {
  const toks = tokenize(line.toUpperCase());
  const idx = toks.findIndex((t) => EXPIRY.test(t) || DECIMAL.test(t));
  return toks.slice(0, Math.max(0, idx - 1)).join("").replace(/[^A-Z]/g, "").length;
};

/**
 * Narrow thermal bills often wrap long item names: the name sits on one line
 * and batch / expiry / qty / amounts on the next. Join such pairs.
 */
function joinWrappedRows(lines: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1];
    const looksLikeName = (startsWithSerial(line) || JA_CODE.test(line)) && !hasAmounts(line) && !HEADER_HINT.test(line);
    if (looksLikeName && next && hasAmounts(next) && !startsWithSerial(next) && !JA_CODE.test(next) && lettersBeforeNumbers(next) <= 2) {
      out.push(`${line} ${next}`);
      i++;
    } else {
      out.push(line);
    }
  }
  return out;
}

/** OCR often adds or drops a digit in printed Jan Aushadhi codes, e.g. [220] → [2203]. */
function janAushadhiByCode(code: string, name: string, registry: DrugRegistry) {
  const exact = registry.byJanAushadhiCode(code);
  if (exact) return { drug: exact, score: 1 };
  const candidates = registry
    .all()
    .filter((d) => d.isJanAushadhi && d.janAushadhi)
    .filter((d) => {
      const c = d.janAushadhi!.code;
      return Math.abs(c.length - code.length) <= 1 && (code.startsWith(c) || c.startsWith(code));
    })
    .map((d) => ({ drug: d, score: Math.max(...[d.brand, ...d.aliases].map((a) => similarity(name, a))) }))
    .filter((x) => x.score >= 0.45)
    .sort((a, b) => b.score - a.score);
  return candidates[0] ? { drug: candidates[0].drug, score: Math.max(0.8, candidates[0].score) } : null;
}

export function parseBillText(text: string, registry: DrugRegistry = localRegistry): ParsedBill {
  const lines: BillLine[] = [];
  let total: number | null = null;
  const drugs = registry.all();
  const rows = joinWrappedRows(
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean),
  );

  for (const line of rows) {
    const totalMatch = line.match(/TOTAL[^\d]*(\d+(?:\.\d{1,2})?)\s*$/i);
    if (totalMatch) {
      total = Number(totalMatch[1]);
      continue;
    }

    const tokens = tokenize(line.toUpperCase());
    if (tokens.length < 3) continue;
    if (HEADER_HINT.test(line)) continue;
    // Item rows start with a serial number — or, when OCR garbles it, carry a Jan Aushadhi code.
    const serial = /^\d{1,3}[.)]?$/.test(tokens[0]);
    const jaCodeIdx = tokens.findIndex((t) => JA_CODE.test(t));
    if (!serial && !(jaCodeIdx >= 0 && jaCodeIdx <= 1)) continue;

    const body = serial ? tokens.slice(1) : tokens.slice(jaCodeIdx);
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

    const jaDrug = jaCode ? janAushadhiByCode(jaCode, name, registry) : null;
    if (jaDrug) {
      drugId = jaDrug.drug.id;
      score = jaDrug.score;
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
