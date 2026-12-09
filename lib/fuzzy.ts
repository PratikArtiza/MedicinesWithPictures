import type { DrugRecord } from "./types";

/**
 * Dependency-free fuzzy matching tuned for noisy thermal-bill OCR and
 * handwritten brand names. Pure TypeScript so it runs identically in the
 * browser, on the server and in tests.
 */

const FORM_WORDS = new Set([
  "TAB", "TABS", "TABLET", "TABLETS", "CAP", "CAPS", "CAPSULE", "CAPSULES",
  "SYP", "SYR", "SYRUP", "INH", "INHALER", "STRIP", "STRIPS", "IP", "BP", "USP",
  "GR", "SR", "ER", "CR", "XR", "BOTTLE", "S", "PCS", "NOS",
]);

/** Fix classic OCR confusions where a digit sits between two letters (D0LO → DOLO). */
function fixOcrConfusions(s: string): string {
  return s
    .replace(/(?<=[A-Z])0(?=[A-Z])/g, "O")
    .replace(/(?<=[A-Z])1(?=[A-Z])/g, "I")
    .replace(/(?<=[A-Z])5(?=[A-Z])/g, "S")
    .replace(/(?<=[A-Z])8(?=[A-Z])/g, "B")
    .replace(/(?<=[A-Z])6(?=[A-Z])/g, "G");
}

export function normalizeName(raw: string): string {
  let s = raw.toUpperCase();
  s = s.replace(/\[\d{1,5}\]/g, " "); // Jan Aushadhi codes like [212]
  s = fixOcrConfusions(s);
  s = s.replace(/(\d+)\s*'?\s*S\b/g, " "); // pack descriptors like 10'S / 15S
  s = s.replace(/([A-Z])(\d)/g, "$1 $2").replace(/(\d)([A-Z])/g, "$1 $2");
  s = s.replace(/[^A-Z0-9.]+/g, " ");
  const tokens = s
    .split(" ")
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t && !FORM_WORDS.has(t));
  // Collapse unit suffixes so "40 MG" and "40" compare equally.
  return tokens.filter((t) => !["MG", "MCG", "ML", "IU", "G"].includes(t)).join(" ");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let cur = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

export function ratio(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

function numbersIn(s: string): string[] {
  return s.match(/\d+(?:\.\d+)?/g) ?? [];
}

/**
 * Similarity of an observed string to a canonical alias, 0..1.
 * Letters are compared with edit distance; numbers (strengths) must agree —
 * a strength mismatch is a safety issue, so it is penalised heavily.
 */
export function similarity(observed: string, alias: string): number {
  const o = normalizeName(observed);
  const a = normalizeName(alias);
  if (!o || !a) return 0;
  const oLetters = o.replace(/[^A-Z]/g, "");
  const aLetters = a.replace(/[^A-Z]/g, "");
  let letterScore = ratio(oLetters, aLetters);
  // Allow the alias to be a prefix of a longer observed string (extra words on bills).
  if (oLetters.length > aLetters.length && aLetters.length >= 4) {
    letterScore = Math.max(letterScore, ratio(oLetters.slice(0, aLetters.length), aLetters) - 0.05);
  }
  const oNums = numbersIn(o);
  const aNums = numbersIn(a);
  let numFactor = 1;
  if (aNums.length) {
    const missing = aNums.filter((n) => !oNums.includes(n));
    if (missing.length) numFactor = oNums.length ? 0.6 : 0.85;
  } else if (oNums.length) {
    numFactor = 0.95;
  }
  return Math.max(0, Math.min(1, letterScore * numFactor));
}

export interface MatchResult {
  drug: DrugRecord;
  score: number;
}

export function rankDrugs(observed: string, drugs: DrugRecord[]): MatchResult[] {
  const results: MatchResult[] = drugs.map((drug) => {
    const candidates = [drug.brand, ...drug.aliases];
    let best = 0;
    for (const c of candidates) best = Math.max(best, similarity(observed, c));
    return { drug, score: best };
  });
  return results.sort((x, y) => y.score - x.score);
}

export const MATCH_CONFIDENT = 0.8;
export const MATCH_PROBABLE = 0.62;

export interface BestMatch {
  drug: DrugRecord | null;
  score: number;
  /** Close runner-up with a DIFFERENT salt: possible look-alike / sound-alike confusion. */
  lookAlike: DrugRecord | null;
}

export function bestMatch(
  observed: string,
  drugs: DrugRecord[],
  opts: { preferIds?: string[] } = {},
): BestMatch {
  const ranked = rankDrugs(observed, drugs).map((r) => ({
    ...r,
    // Small boost for candidates we already expect (e.g. medicines on the bill).
    score: opts.preferIds?.includes(r.drug.id) ? Math.min(1, r.score + 0.05) : r.score,
  }));
  ranked.sort((x, y) => y.score - x.score);
  const top = ranked[0];
  if (!top || top.score < MATCH_PROBABLE) {
    return { drug: null, score: top?.score ?? 0, lookAlike: null };
  }
  const runnerUp = ranked.find(
    (r) => r.drug.saltId !== top.drug.saltId && top.score - r.score < 0.1 && r.score >= MATCH_PROBABLE,
  );
  return { drug: top.drug, score: top.score, lookAlike: runnerUp?.drug ?? null };
}
