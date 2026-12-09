import registryJson from "@/data/indian_drugs.json";
import casesJson from "@/data/sample_cases.json";
import type {
  Component,
  DrugRecord,
  RegistryFile,
  SaltInfo,
  SampleCase,
} from "./types";

/**
 * Local registry adapter.
 *
 * This prototype ships a small JSON registry. The interface below is the seam
 * where the ABDM National Drug Registry (or any other authoritative source)
 * can be plugged in — see docs/GOVT_INTEGRATION_GUIDE.md.
 */
export interface DrugRegistry {
  all(): DrugRecord[];
  get(id: string | null | undefined): DrugRecord | undefined;
  salt(id: string): SaltInfo | undefined;
  byJanAushadhiCode(code: string): DrugRecord | undefined;
}

const registry = registryJson as unknown as RegistryFile;
const drugsById = new Map(registry.drugs.map((d) => [d.id, d]));
const saltsById = new Map(registry.salts.map((s) => [s.id, s]));

export const localRegistry: DrugRegistry = {
  all: () => registry.drugs,
  get: (id) => (id ? drugsById.get(id) : undefined),
  salt: (id) => saltsById.get(id),
  byJanAushadhiCode: (code) =>
    registry.drugs.find((d) => d.isJanAushadhi && d.janAushadhi?.code === code),
};

export const registryMeta = registry.meta;

export const sampleCases = casesJson as unknown as SampleCase[];

export function getSampleCase(id: string | null | undefined): SampleCase | undefined {
  return id ? sampleCases.find((c) => c.id === id) : undefined;
}

// ------------------------------------------------------------ equivalence

export function canonicalIngredient(name: string): string {
  const n = name.trim().toLowerCase();
  return registry.synonyms[n] ?? n;
}

function componentKey(c: Component): string {
  return `${canonicalIngredient(c.name)}|${c.amount}|${c.unit}`;
}

function sortedKeys(cs: Component[]): string[] {
  return cs.map(componentKey).sort();
}

function sortedNames(cs: Component[]): string[] {
  return cs.map((c) => canonicalIngredient(c.name)).sort();
}

export type Equivalence =
  | "same-product"
  | "equivalent" // same ingredients, same strengths, same release
  | "strength-differs" // same ingredients, different strength or release
  | "different";

export function compareDrugs(a: DrugRecord, b: DrugRecord): Equivalence {
  if (a.id === b.id) return "same-product";
  const namesA = sortedNames(a.components).join("+");
  const namesB = sortedNames(b.components).join("+");
  if (namesA !== namesB) return "different";
  const keysA = sortedKeys(a.components).join("+");
  const keysB = sortedKeys(b.components).join("+");
  if (keysA !== keysB) return "strength-differs";
  const relA = a.components.map((c) => `${canonicalIngredient(c.name)}:${c.release ?? "IR"}`).sort().join();
  const relB = b.components.map((c) => `${canonicalIngredient(c.name)}:${c.release ?? "IR"}`).sort().join();
  if (relA !== relB) return "strength-differs";
  return "equivalent";
}

export function compositionLabel(d: DrugRecord): string {
  return d.components
    .map((c) => {
      const pretty = canonicalIngredient(c.name)
        .split(" ")
        .map((w) => (/\d/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(" ");
      const rel = c.release && c.release !== "IR" ? ` ${c.release}` : "";
      return `${pretty} ${c.amount} ${c.unit}${rel}`;
    })
    .join(" + ");
}
