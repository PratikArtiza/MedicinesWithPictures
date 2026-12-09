import { APP } from "@/config/app";
import { itemLabel } from "./item-label";
import { describeScheduleEn, dosesPerDay } from "./dosage";
import { compositionLabel, localRegistry, type DrugRegistry } from "./registry";
import type { DoseSchedule, ReconciledItem } from "./types";

/**
 * Builds an HL7 FHIR R4 document Bundle shaped after the ABDM
 * "PrescriptionRecord" profile published by NRCeS (FHIR Implementation Guide
 * for ABDM): a Bundle of type "document" whose FIRST entry is a Composition
 * (type SNOMED CT 440545006 "Prescription record"), followed by Patient,
 * Practitioner and MedicationRequest resources.
 *
 * IMPORTANT
 * - Medication codes are carried as text only. Real deployments must code
 *   medicines from the ABDM Drug Registry / SNOMED CT India extension; we do
 *   not invent codes.
 * - Patient and practitioner are pseudonymised. ABHA linking requires the
 *   ABDM consent flow (HIP/HIU) — see docs/GOVT_INTEGRATION_GUIDE.md.
 * - Validate against the official IG with the HL7 validator before use.
 */

const NRCES = "https://nrces.in/ndhm/fhir/r4/StructureDefinition";
const SNOMED = "http://snomed.info/sct";
const UCUM = "http://unitsofmeasure.org";

type Json = Record<string, unknown>;

function uuid(seed: string): string {
  // Deterministic, dependency-free UUID-shaped id (stable for a given input).
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i++) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 + seed.charCodeAt(i), 2246822519) >>> 0;
  }
  const hex = (n: number) => n.toString(16).padStart(8, "0");
  const a = hex(h1);
  const b = hex(h2);
  const c = hex(Math.imul(h1 ^ h2, 2654435761) >>> 0);
  const d = hex((h1 + h2) >>> 0);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-a${c.slice(1, 4)}-${c.slice(4)}${d}`;
}

/** FHIR Timing.repeat.when codes (HL7 event-timing value set). */
function whenCodes(s: DoseSchedule): string[] {
  const out: string[] = [];
  const meal = (slot: "M" | "D" | "V") =>
    s.food === "before" || s.food === "empty" ? `AC${slot}` : s.food === "after" ? `PC${slot}` : s.food === "with" ? `C${slot}` : null;
  if (s.morning) out.push(meal("M") ?? "MORN");
  if (s.afternoon) out.push(meal("D") ?? "AFT");
  if (s.night) out.push(s.bedtime ? "HS" : meal("V") ?? "NIGHT");
  return out;
}

function foodInstruction(s: DoseSchedule): string | null {
  switch (s.food) {
    case "before":
      return "Before food";
    case "after":
      return "After food";
    case "with":
      return "With food";
    case "empty":
      return "On an empty stomach";
    default:
      return null;
  }
}

export interface FhirBuildInput {
  items: ReconciledItem[];
  authoredOn?: string;
  /** Pseudonymous reference only — never put the real patient name here. */
  patientRef?: string;
  advice?: string | null;
}

export function buildPrescriptionBundle(
  input: FhirBuildInput,
  registry: DrugRegistry = localRegistry,
): Json {
  const now = input.authoredOn ?? new Date().toISOString();
  const seed = `${now}|${input.items.map((i) => i.key + i.drugId).join(",")}`;
  const bundleId = uuid(`bundle|${seed}`);
  const compositionId = uuid(`composition|${seed}`);
  const patientId = uuid(`patient|${input.patientRef ?? "anonymous"}`);
  const practitionerId = uuid(`practitioner|${seed}`);

  const medicationRequests = input.items
    .filter((i) => itemLabel(i, registry).name)
    .map((item, idx) => {
      const drug = registry.get(item.drugId);
      const label = itemLabel(item, registry);
      const s = item.schedule;
      const perDay = dosesPerDay(s);
      const id = uuid(`medreq|${seed}|${idx}`);
      const unit = label.unit ?? "dose";
      const repeat: Json = {};
      if (!s.asNeeded) {
        repeat.frequency = perDay || undefined;
        repeat.period = 1;
        repeat.periodUnit = "d";
        const when = whenCodes(s);
        if (when.length) repeat.when = when;
      }
      if (s.durationDays) {
        repeat.boundsDuration = { value: s.durationDays, unit: "days", system: UCUM, code: "d" };
      }
      const additional = [foodInstruction(s), s.bedtime ? "At bedtime" : null]
        .filter(Boolean)
        .map((text) => ({ text }));
      const notes: Json[] = [];
      if (item.dispensed) {
        notes.push({
          text: `Dispensed per pharmacy bill: ${item.billedQty ?? "?"} ${unit}(s) of ${label.name}.`,
        });
      }
      if (drug && item.prescribed && item.prescribed.drugId && item.prescribed.drugId !== drug.id) {
        const p = registry.get(item.prescribed.drugId);
        if (p) notes.push({ text: `Prescribed as ${p.brand}; substituted with ${drug.brand}.` });
      }
      for (const f of item.flags.filter((f) => f.severity === "warning" || f.severity === "danger")) {
        notes.push({ text: `[${f.code}] ${f.message}${item.confirmed ? " (confirmed by user)" : ""}` });
      }
      const resource: Json = {
        resourceType: "MedicationRequest",
        id,
        meta: { profile: [`${NRCES}/MedicationRequest`] },
        status: "active",
        intent: "order",
        medicationCodeableConcept: {
          // TODO(ABDM): add coding from the National Drug Registry / SNOMED CT India extension.
          text: drug
            ? `${drug.brand} (${compositionLabel(drug)}) ${drug.form}`
            : `${label.name} (not in local drug registry; as printed on the bill)`,
        },
        subject: { reference: `urn:uuid:${patientId}`, display: "Patient (pseudonymised)" },
        authoredOn: now,
        requester: { reference: `urn:uuid:${practitionerId}`, display: "Prescriber (redacted)" },
        dosageInstruction: [
          {
            text: describeScheduleEn(s),
            additionalInstruction: additional.length ? additional : undefined,
            timing: Object.keys(repeat).length ? { repeat } : undefined,
            asNeededBoolean: s.asNeeded || undefined,
            maxDosePerPeriod:
              s.asNeeded && s.maxPerDay
                ? {
                    numerator: { value: s.maxPerDay, unit },
                    denominator: { value: 1, unit: "day", system: UCUM, code: "d" },
                  }
                : undefined,
            route: { text: drug?.form === "inhaler" || label.unit === "puff" ? "Inhalation" : "Oral" },
            doseAndRate: [
              {
                doseQuantity: {
                  value: s.amountPerIntake ?? (s.asNeeded ? 1 : Math.max(s.morning, s.afternoon, s.night) || 1),
                  unit,
                },
              },
            ],
          },
        ],
        dispenseRequest:
          item.expectedQty != null || s.durationDays
            ? {
                quantity: item.expectedQty != null ? { value: item.expectedQty, unit } : undefined,
                expectedSupplyDuration: s.durationDays
                  ? { value: s.durationDays, unit: "days", system: UCUM, code: "d" }
                  : undefined,
              }
            : undefined,
        note: notes.length ? notes : undefined,
      };
      return { fullUrl: `urn:uuid:${id}`, resource: stripUndefined(resource) };
    });

  const prescriptionType = {
    coding: [{ system: SNOMED, code: "440545006", display: "Prescription record" }],
    text: "Prescription record",
  };

  const composition = {
    resourceType: "Composition",
    id: compositionId,
    meta: { versionId: "1", lastUpdated: now, profile: [`${NRCES}/PrescriptionRecord`] },
    language: "en-IN",
    identifier: { system: APP.fhirIdentifierSystem, value: compositionId },
    status: "final",
    type: prescriptionType,
    subject: { reference: `urn:uuid:${patientId}`, display: "Patient (pseudonymised)" },
    date: now,
    author: [{ reference: `urn:uuid:${practitionerId}`, display: "Prescriber (redacted)" }],
    title: "Prescription record",
    section: [
      {
        title: "Prescription record",
        code: prescriptionType,
        entry: medicationRequests.map((m) => ({ reference: m.fullUrl, type: "MedicationRequest" })),
      },
      ...(input.advice
        ? [{ title: "Advice", text: { status: "generated", div: `<div xmlns="http://www.w3.org/1999/xhtml">${escapeXml(input.advice)}</div>` } }]
        : []),
    ],
  };

  const bundle = {
    resourceType: "Bundle",
    id: bundleId,
    meta: {
      versionId: "1",
      lastUpdated: now,
      profile: [`${NRCES}/DocumentBundle`],
      security: [
        {
          system: "http://terminology.hl7.org/CodeSystem/v3-Confidentiality",
          code: "V",
          display: "very restricted",
        },
      ],
    },
    identifier: { system: APP.fhirIdentifierSystem, value: bundleId },
    type: "document",
    timestamp: now,
    entry: [
      { fullUrl: `urn:uuid:${compositionId}`, resource: composition },
      {
        fullUrl: `urn:uuid:${patientId}`,
        resource: {
          resourceType: "Patient",
          id: patientId,
          meta: { profile: [`${NRCES}/Patient`] },
          identifier: [{ system: APP.fhirIdentifierSystem, value: input.patientRef ?? "pseudonymous-patient" }],
          name: [{ text: "Redacted (DPDP)" }],
        },
      },
      {
        fullUrl: `urn:uuid:${practitionerId}`,
        resource: {
          resourceType: "Practitioner",
          id: practitionerId,
          meta: { profile: [`${NRCES}/Practitioner`] },
          name: [{ text: "Redacted (DPDP)" }],
        },
      },
      ...medicationRequests,
    ],
  };
  return stripUndefined(bundle) as Json;
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
