// Shared domain types for DoseVeda.

export const LANGS = ["en", "hi", "bn", "ta", "te", "mr"] as const;
export type LangCode = (typeof LANGS)[number];

export type Localized<T = string> = Record<LangCode, T>;

export type DosageForm = "tablet" | "capsule" | "syrup" | "inhaler";
export type DoseUnit = "tablet" | "capsule" | "ml" | "puff";
export type Schedule = "H" | "H1" | "none" | "unknown";
export type Release = "IR" | "SR" | "PR" | "EC";

export interface Component {
  /** Canonical lowercase ingredient name, e.g. "amoxicillin". */
  name: string;
  amount: number;
  unit: "mg" | "mcg" | "IU" | "g" | "mg/5ml" | "mcg/dose";
  release?: Release;
  note?: string;
}

export interface PillVisualSpec {
  shape: "round" | "oval" | "oblong" | "capsule";
  color: string;
  secondaryColor?: string;
  scoreLine: boolean;
  coating?: "film" | "enteric" | "plain" | "sugar";
  /** Always true in this prototype: drawings are NOT verified product descriptions. */
  illustrative: true;
}

export interface JanAushadhiRef {
  code: string;
  name: string;
  unitSize: string;
}

export interface DrugRecord {
  id: string;
  brand: string;
  aliases: string[];
  manufacturer: string;
  saltId: string;
  components: Component[];
  form: DosageForm;
  doseUnit: DoseUnit;
  packSize: number;
  visual?: PillVisualSpec;
  schedule: Schedule;
  isJanAushadhi: boolean;
  janAushadhi: JanAushadhiRef | null;
  janAushadhiNote?: string;
  mrpPerUnitInr: number;
  priceIsIllustrative: true;
  verified: false;
}

export interface SaltInfo {
  id: string;
  displayName: string;
  therapeuticClass: string;
  isAntibiotic?: boolean;
  purpose: Localized;
  cautions: Localized<string[]>;
}

export interface RegistryFile {
  meta: {
    name: string;
    version: string;
    status: string;
    disclaimer: string;
    sources: string[];
    lastReviewed: string | null;
  };
  synonyms: Record<string, string>;
  salts: SaltInfo[];
  drugs: DrugRecord[];
}

// ---------------------------------------------------------------- dosage

export type FoodRelation = "before" | "after" | "with" | "empty" | "any";

export interface DoseSchedule {
  morning: number;
  afternoon: number;
  night: number;
  /** "Take only when needed" (SOS / PRN). */
  asNeeded: boolean;
  maxPerDay: number | null;
  food: FoodRelation;
  bedtime: boolean;
  /** null = continue until the doctor says / unknown. */
  durationDays: number | null;
  /** Amount per intake for liquids/inhalers (e.g. 5 ml, 2 puffs). */
  amountPerIntake?: number;
}

// ---------------------------------------------------------------- bill

export interface BillLine {
  index: number;
  raw: string;
  drugId: string | null;
  matchScore: number;
  /** A close second candidate with a different salt — possible look-alike confusion. */
  lookAlikeId: string | null;
  qty: number | null;
  batch: string | null;
  expiry: string | null;
  rate: number | null;
  amount: number | null;
}

// ---------------------------------------------------------------- prescription read

export type FrequencyCode = "OD" | "BD" | "TDS" | "QID" | "HS" | "SOS" | "STAT";

export interface RxReadItem {
  rawText?: string;
  brandRead: string;
  matchedBillIndex?: number | null;
  pattern?: string | null;
  frequencyCode?: FrequencyCode | null;
  food?: FoodRelation | null;
  durationDays?: number | null;
  sos?: boolean;
  maxPerDay?: number | null;
  amountPerIntake?: number | null;
  confidence: { brand: number; dose: number; duration: number };
  note?: string;
}

export type ProviderName = "mock" | "ollama" | "openai-compatible" | "manual";

export interface RxReadResult {
  provider: ProviderName;
  model?: string;
  items: RxReadItem[];
  advice?: string | null;
  requiresManualEntry?: boolean;
  warnings: string[];
  durationMs?: number;
}

// ---------------------------------------------------------------- cross-check

export type Severity = "ok" | "info" | "warning" | "danger";

export type FlagCode =
  | "QTY_OK"
  | "QTY_SHORT"
  | "QTY_EXTRA"
  | "QTY_NOT_CHECKED"
  | "NOT_BILLED"
  | "NOT_PRESCRIBED"
  | "GENERIC_EQUIVALENT"
  | "BRAND_EQUIVALENT"
  | "STRENGTH_MISMATCH"
  | "DIFFERENT_MEDICINE"
  | "LOW_CONFIDENCE_READ"
  | "LOOK_ALIKE_NAME"
  | "INTERACTION_SPACING_OK"
  | "INTERACTION_SPACING_RISK"
  | "UNMATCHED_NAME"
  | "MANUAL_ENTRY";

export interface Flag {
  code: FlagCode;
  severity: Severity;
  message: string;
}

export interface ReconciledItem {
  key: string;
  prescribed: { brandRead: string; drugId: string | null; matchScore: number } | null;
  dispensed: { billIndex: number; drugId: string | null; raw: string } | null;
  /** The drug the patient actually holds (bill first, prescription as fallback). */
  drugId: string | null;
  schedule: DoseSchedule;
  billedQty: number | null;
  expectedQty: number | null;
  runsOutOnDay: number | null;
  flags: Flag[];
  status: Severity;
  needsConfirmation: boolean;
  confirmed: boolean;
}

export interface SampleCase {
  id: string;
  title: string;
  subtitle: string;
  story: string;
  tags: string[];
  images: { bill: string; rx: string };
  patient: { name: string; age: number; sex: "M" | "F"; phone: string };
  doctor: {
    name: string;
    qualification: string;
    regNo: string;
    clinic: string;
    address: string;
    phone: string;
  };
  pharmacy: {
    name: string;
    address: string;
    gstin: string;
    dlNo: string;
    phone: string;
    billNo: string;
    date: string;
  };
  billItems: {
    printed: string;
    batch: string;
    exp: string;
    qty: number;
    rate: number;
  }[];
  rxLines: { text: string; sig: string; duration: string; note: string }[];
  rxAdvice: string;
  /** Handwriting font used by the sample generator. */
  handwriting?: string;
  rxNotes?: { complaints: string; vitals: string; diagnosis: string };
  precomputedBillOcr: string;
  precomputedRxRead: Omit<RxReadResult, "provider" | "warnings" | "durationMs">;
}
