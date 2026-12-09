/**
 * DPDP-Act-minded PII redaction for OCR text.
 *
 * Runs locally (browser or server) BEFORE any text leaves the device or is
 * sent to an AI model. It masks direct identifiers of the patient, the doctor
 * and the shop. Medicine names, quantities and dates are kept because they
 * are needed for the cross-check.
 *
 * Limits (documented honestly): regex redaction works on printed, structured
 * text. Handwritten identifiers on a prescription image cannot be reliably
 * found this way — for images DoseVeda offers a "mask header band" option.
 */

export type PiiType =
  | "PATIENT_NAME"
  | "PHONE"
  | "GSTIN"
  | "DOCTOR"
  | "REG_NO"
  | "DL_NO"
  | "ABHA"
  | "EMAIL"
  | "AADHAAR";

export interface PiiFinding {
  type: PiiType;
  original: string;
  start: number;
  end: number;
}

interface Rule {
  type: PiiType;
  re: RegExp;
  /** Capture group holding the sensitive value (0 = whole match). */
  group?: number;
}

const RULES: Rule[] = [
  { type: "ABHA", re: /\b\d{2}-\d{4}-\d{4}-\d{4}\b/g },
  { type: "AADHAAR", re: /\b[2-9]\d{3}\s\d{4}\s\d{4}\b/g },
  { type: "GSTIN", re: /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g },
  { type: "EMAIL", re: /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g },
  { type: "PHONE", re: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/g },
  {
    type: "PATIENT_NAME",
    re: /\b(?:Patient(?:\s*Name)?|Pt\.?\s*Name|Name|Mr\.|Mrs\.|Ms\.|Shri|Smt\.?)\s*[:\-]?\s*([A-Za-z][A-Za-z.]*(?:\s+[A-Za-z][A-Za-z.]*){0,3}?)(?=\s{2,}|\s+(?:Mob|Ph|Age|Sex|M\b|F\b|\d)|$)/gim,
    group: 1,
  },
  {
    type: "DOCTOR",
    re: /\b((?:Dr|DR)(?:\.\s*|\s+)[A-Z][A-Za-z.]*(?:\s+(?!Reg\b|REG\b|Ph\b|PH\b|Mob\b|MOB\b|No\b)[A-Z][A-Za-z.]*){0,3})/g,
    group: 1,
  },
  { type: "REG_NO", re: /\bReg(?:istration)?\.?\s*No\.?\s*[:\-]?\s*([A-Z0-9/\-]+)/gi, group: 1 },
  { type: "DL_NO", re: /\bD\.?\s*L\.?\s*No\.?\s*[:\-]?\s*([A-Z0-9/\-]+)/gi, group: 1 },
];

export function findPii(text: string): PiiFinding[] {
  const findings: PiiFinding[] = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = rule.re.exec(text))) {
      const g = rule.group ?? 0;
      const value = m[g];
      if (!value) continue;
      const offset = g === 0 ? 0 : m[0].indexOf(value);
      const start = m.index + offset;
      findings.push({ type: rule.type, original: value, start, end: start + value.length });
    }
  }
  // Drop overlaps, keeping the earliest / longest finding.
  findings.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: PiiFinding[] = [];
  for (const f of findings) {
    const last = kept[kept.length - 1];
    if (last && f.start < last.end) continue;
    kept.push(f);
  }
  return kept;
}

export function mask(value: string, type: PiiType): string {
  const label = `[${type.replace("_", " ")}]`;
  if (type === "PHONE") return value.replace(/\d(?=\d{2})/g, "•");
  return label;
}

export function redactText(text: string): { redacted: string; findings: PiiFinding[] } {
  const findings = findPii(text);
  let out = "";
  let cursor = 0;
  for (const f of findings) {
    out += text.slice(cursor, f.start) + mask(f.original, f.type);
    cursor = f.end;
  }
  out += text.slice(cursor);
  return { redacted: out, findings };
}
