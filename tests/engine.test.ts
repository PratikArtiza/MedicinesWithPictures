import { describe, expect, it } from "vitest";
import { parseBillText } from "@/lib/bill-parser";
import { reconcile, reconcileBillOnly, finalizeItems } from "@/lib/crosscheck";
import { buildPrescriptionBundle } from "@/lib/fhir";
import { cleanBillName, itemLabel } from "@/lib/item-label";
import {
  EMPTY_SCHEDULE,
  expectedQuantity,
  parseDurationDays,
  parseFood,
  parseFrequencyCode,
  parsePattern,
  runsOutOnDay,
  scheduleFromRead,
} from "@/lib/dosage";
import { bestMatch, normalizeName, similarity } from "@/lib/fuzzy";
import { compareDrugs, localRegistry, sampleCases } from "@/lib/registry";
import { redactText } from "@/lib/redaction";
import type { RxReadResult } from "@/lib/types";

const drugs = localRegistry.all();
const get = (id: string) => localRegistry.get(id)!;

function runCase(id: string) {
  const c = sampleCases.find((s) => s.id === id)!;
  const bill = parseBillText(c.precomputedBillOcr);
  const rx: RxReadResult = { provider: "mock", warnings: [], ...c.precomputedRxRead };
  return { c, bill, result: reconcile(bill.lines, rx) };
}

describe("fuzzy matching", () => {
  it("normalises OCR confusions and pack descriptors", () => {
    expect(normalizeName("D0LO 650 TAB")).toBe("DOLO 650");
    expect(normalizeName("M0NTAIR LC TAB 10'S")).toBe("MONTAIR LC");
    expect(normalizeName("[212] PANTOPRAZOLE GR TAB IP 40MG")).toBe("PANTOPRAZOLE 40");
  });

  it("matches noisy thermal-bill strings to the right brand", () => {
    expect(bestMatch("AUGMNTN 625 DUO TAB", drugs).drug?.id).toBe("augmentin-625-duo");
    expect(bestMatch("EC0SPRIN 75 TAB", drugs).drug?.id).toBe("ecosprin-75");
    expect(bestMatch("GLYCOMET-GP 1 TAB", drugs).drug?.id).toBe("glycomet-gp-1");
  });

  it("penalises strength mismatches", () => {
    expect(similarity("DOLO 500", "DOLO 650")).toBeLessThan(0.7);
    expect(similarity("DOLO 650", "DOLO 650")).toBe(1);
  });

  it("flags look-alike names when the strength is missing", () => {
    const m = bestMatch("Telma", drugs);
    expect(m.drug).not.toBeNull();
    expect(m.lookAlike).not.toBeNull();
  });

  it("returns no match for unknown names", () => {
    expect(bestMatch("XYZQWERTY 99", drugs).drug).toBeNull();
  });
});

describe("dosage shorthand", () => {
  it("parses patterns, codes, food and duration", () => {
    expect(parsePattern("1 - 0 - 1")).toEqual([1, 0, 1]);
    expect(parsePattern("½-0-½")).toEqual([0.5, 0, 0.5]);
    expect(parseFrequencyCode("Tab X BD")).toBe("BD");
    expect(parseFrequencyCode("SOS for fever")).toBe("SOS");
    expect(parseFood("1-0-1 AC")).toBe("before");
    expect(parseFood("after food")).toBe("after");
    expect(parseFood("empty stomach")).toBe("empty");
    expect(parseDurationDays("x 7 days")).toBe(7);
    expect(parseDurationDays("x 1 month")).toBe(30);
    expect(parseDurationDays("x 2 wks")).toBe(14);
  });

  it("computes quantity and run-out day", () => {
    const s = scheduleFromRead({
      brandRead: "Augmentin",
      pattern: "1-0-1",
      durationDays: 7,
      confidence: { brand: 1, dose: 1, duration: 1 },
    });
    expect(expectedQuantity(s)).toBe(14);
    expect(runsOutOnDay(s, 10)).toBe(6);
    expect(runsOutOnDay(s, 14)).toBeNull();
  });

  it("does not count SOS doses", () => {
    const s = scheduleFromRead({
      brandRead: "Dolo",
      frequencyCode: "SOS",
      sos: true,
      confidence: { brand: 1, dose: 1, duration: 1 },
    });
    expect(s.asNeeded).toBe(true);
    expect(expectedQuantity(s)).toBeNull();
  });
});

describe("bill parsing", () => {
  it.each(sampleCases.map((c) => [c.id, c] as const))("parses %s", (_id, c) => {
    const bill = parseBillText(c.precomputedBillOcr);
    expect(bill.lines).toHaveLength(c.billItems.length);
    bill.lines.forEach((line, i) => {
      expect(line.drugId).not.toBeNull();
      expect(line.qty).toBe(c.billItems[i].qty);
      expect(line.batch).toBe(c.billItems[i].batch);
    });
    const total = c.billItems.reduce((s, b) => s + b.qty * b.rate, 0);
    expect(bill.total).toBeCloseTo(total, 1);
  });

  it("uses Jan Aushadhi codes when printed", () => {
    const bill = parseBillText("1 [1221] THYROXINE SODIUM TAB IP 50MCG TX0150 07/27 100 0.60 60.00");
    expect(bill.lines[0].drugId).toBe("ja-1221-thyroxine-50");
    expect(bill.lines[0].matchScore).toBe(1);
  });

  it("joins wrapped rows and tolerates garbled serials and Jan Aushadhi codes (real OCR output)", () => {
    const ocr = [
      "SN ITEM BATCH EXP QTY RATE AMT",
      "i [212] PANTOPRAZOLE GR TAB IP 40MG",
      "PZ2611 10/27 30 41.390 39.00",
      "BR [1221] THYROXINE SODIUM TAB IP 50MCG",
      "TX0150 07/27 100 0.60 60.00",
      "BE [2203] CALCIUM 500MG + VIT D3 25010 TAB",
      "CcD2250 08/27 30 2.40 72.00",
      "TOTAL (MRP incl. GST) 183.00",
    ].join("\n");
    const bill = parseBillText(ocr);
    expect(bill.lines.map((l) => l.drugId)).toEqual(["ja-212-pantoprazole-40", "ja-1221-thyroxine-50", "ja-220-calcium-d3"]);
    expect(bill.lines.map((l) => l.qty)).toEqual([30, 100, 30]);
    expect(bill.total).toBe(183);
  });

  it("handles bills without batch/expiry columns", () => {
    const bill = parseBillText("1 DOLO 650 TAB 15 2.06 30.90");
    expect(bill.lines[0].drugId).toBe("dolo-650");
    expect(bill.lines[0].qty).toBe(15);
  });
});

describe("cross-check — sample cases", () => {
  it("case 1: antibiotic short supply is a danger, Montair needs confirmation", () => {
    const { result } = runCase("case1-acute");
    const aug = result.items.find((i) => i.drugId === "augmentin-625-duo")!;
    expect(aug.expectedQty).toBe(14);
    expect(aug.billedQty).toBe(10);
    expect(aug.runsOutOnDay).toBe(6);
    expect(aug.status).toBe("danger");
    expect(aug.flags.some((f) => f.code === "QTY_SHORT")).toBe(true);

    const dolo = result.items.find((i) => i.drugId === "dolo-650")!;
    expect(dolo.schedule.asNeeded).toBe(true);
    expect(dolo.flags.some((f) => f.code === "QTY_NOT_CHECKED")).toBe(true);

    const montair = result.items.find((i) => i.drugId === "montair-lc")!;
    expect(montair.needsConfirmation).toBe(true);
    expect(montair.flags.some((f) => f.code === "LOW_CONFIDENCE_READ")).toBe(true);

    const pand = result.items.find((i) => i.drugId === "pan-d")!;
    expect(pand.flags.some((f) => f.code === "QTY_EXTRA")).toBe(true);

    // Cough syrup: 5 ml three times a day for 5 days = 75 ml, so one 100 ml bottle is enough.
    const syrup = result.items.find((i) => i.drugId === "ascoril-ls-syrup")!;
    expect(syrup.schedule.amountPerIntake).toBe(5);
    expect(syrup.expectedQty).toBe(1);
    expect(syrup.billedQty).toBe(1);
    expect(syrup.flags.find((f) => f.code === "QTY_OK")?.message).toMatch(/75 ml needed, 100 ml per bottle/);
    expect(result.items).toHaveLength(5);
  });

  it("case 2: Ecosprin short by 2 and smudged Glycomet strength", () => {
    const { result } = runCase("case2-chronic");
    const eco = result.items.find((i) => i.drugId === "ecosprin-75")!;
    expect(eco.runsOutOnDay).toBe(29);
    expect(eco.status).toBe("warning");
    const gly = result.items.find((i) => i.drugId === "glycomet-gp-1")!;
    expect(gly.schedule.food).toBe("before");
    expect(gly.flags.some((f) => f.code === "LOW_CONFIDENCE_READ")).toBe(true);
    const atorva = result.items.find((i) => i.drugId === "atorva-10")!;
    expect(atorva.schedule.bedtime).toBe(true);
    expect(atorva.status).toBe("ok");
  });

  it("case 3: Jan Aushadhi generics proven equivalent, savings computed, spacing kept", () => {
    const { result } = runCase("case3-janaushadhi");
    const generics = result.items.filter((i) => i.flags.some((f) => f.code === "GENERIC_EQUIVALENT"));
    expect(generics).toHaveLength(4);
    expect(result.summary.genericSubstitutions).toBe(4);
    expect(result.summary.savingsInr).toBeGreaterThan(500);
    const calcium = result.items.find((i) => i.drugId === "ja-220-calcium-d3")!;
    expect(calcium.flags.some((f) => f.code === "INTERACTION_SPACING_OK")).toBe(true);
    expect(result.items.every((i) => i.status !== "danger")).toBe(true);
  });

  it("detects strength mismatch between prescription and bill", () => {
    const bill = parseBillText("1 CROCIN ADVANCE TAB CR1234 01/28 15 1.40 21.00");
    const rx: RxReadResult = {
      provider: "manual",
      warnings: [],
      items: [
        {
          brandRead: "Dolo 650",
          frequencyCode: "SOS",
          sos: true,
          confidence: { brand: 1, dose: 1, duration: 1 },
        },
      ],
    };
    const { items } = reconcile(bill.lines, rx);
    expect(items[0].flags.some((f) => f.code === "STRENGTH_MISMATCH")).toBe(true);
    expect(items[0].status).toBe("danger");
  });

  it("flags billed-but-not-prescribed and prescribed-but-not-billed", () => {
    const bill = parseBillText("1 AZITHRAL 500 TAB AZ5001 02/28 3 23.50 70.50");
    const rx: RxReadResult = {
      provider: "manual",
      warnings: [],
      items: [{ brandRead: "Telma 40", pattern: "1-0-0", durationDays: 30, confidence: { brand: 1, dose: 1, duration: 1 } }],
    };
    const { items } = reconcile(bill.lines, rx);
    expect(items.find((i) => i.drugId === "telma-40")?.flags.some((f) => f.code === "NOT_BILLED")).toBe(true);
    expect(items.find((i) => i.drugId === "azithral-500")?.flags.some((f) => f.code === "NOT_PRESCRIBED")).toBe(true);
  });

  it("re-evaluates quantity flags after a schedule edit", () => {
    const { result } = runCase("case1-acute");
    const edited = result.items.map((i) =>
      i.drugId === "augmentin-625-duo" ? { ...i, schedule: { ...i.schedule, durationDays: 5 } } : i,
    );
    const aug = finalizeItems(edited).find((i) => i.drugId === "augmentin-625-duo")!;
    expect(aug.flags.some((f) => f.code === "QTY_OK")).toBe(true);
  });

  it("requires re-confirmation when an edit raises a new concern", () => {
    const { result } = runCase("case2-chronic");
    const confirmed = result.items.map((i) => ({ ...i, confirmed: true }));
    // Same concerns after a harmless re-run: confirmation is kept.
    const same = finalizeItems(confirmed).find((i) => i.drugId === "ecosprin-75")!;
    expect(same.confirmed).toBe(true);
    // Shortening Telma supply creates a NEW concern on a previously OK item.
    const edited = finalizeItems(
      confirmed.map((i) => (i.drugId === "telma-40" ? { ...i, schedule: { ...i.schedule, durationDays: 60 } } : i)),
    ).find((i) => i.drugId === "telma-40")!;
    expect(edited.needsConfirmation).toBe(true);
    expect(edited.confirmed).toBe(false);
  });

  it("warns about duplicate paracetamol", () => {
    const bill = parseBillText("1 DOLO 650 TAB DL1 01/28 10 2.06 20.60\n2 COMBIFLAM TAB CF2 01/28 10 2.10 21.00");
    const rx: RxReadResult = {
      provider: "manual",
      warnings: [],
      items: [
        { brandRead: "Dolo 650", pattern: "1-1-1", durationDays: 3, confidence: { brand: 1, dose: 1, duration: 1 } },
        { brandRead: "Combiflam", pattern: "1-0-1", durationDays: 3, confidence: { brand: 1, dose: 1, duration: 1 } },
      ],
    };
    const { items } = reconcile(bill.lines, rx);
    expect(items.every((i) => i.flags.some((f) => f.code === "INTERACTION_SPACING_RISK"))).toBe(true);
  });
});

describe("drug equivalence", () => {
  it("treats Jan Aushadhi thyroxine as equivalent to Thyronorm", () => {
    expect(compareDrugs(get("thyronorm-50"), get("ja-1221-thyroxine-50"))).toBe("equivalent");
  });
  it("does not treat Telma-H as equivalent to Telma 40", () => {
    expect(compareDrugs(get("telma-40"), get("telma-h"))).toBe("different");
  });
  it("separates strengths of the same salt", () => {
    expect(compareDrugs(get("dolo-650"), get("crocin-advance"))).toBe("strength-differs");
  });
});

describe("DPDP redaction", () => {
  it("masks patient, phone, GSTIN, doctor and registration numbers", () => {
    const c = sampleCases[0];
    const { redacted, findings } = redactText(c.precomputedBillOcr);
    expect(redacted).not.toContain("Ramesh Demo");
    expect(redacted).not.toContain("9800000001");
    expect(redacted).not.toContain("27AAAAA0000A1Z5");
    expect(redacted).not.toContain("MMC/SAMPLE/0000");
    expect(redacted).not.toContain("A. K. Sample");
    expect(redacted).toContain("AUGMNTN 625 DUO TAB");
    const types = new Set(findings.map((f) => f.type));
    for (const t of ["PATIENT_NAME", "PHONE", "GSTIN", "DOCTOR", "REG_NO", "DL_NO"]) {
      expect(types.has(t as never)).toBe(true);
    }
  });

  it("does not treat 'DRUG CODE' as a doctor name", () => {
    expect(redactText("SN DRUG CODE / ITEM").findings).toHaveLength(0);
  });
});

// ------------------------------------------------------------ unknown medicines

describe("medicines not in the registry", () => {
  it("cleans a raw bill row into a readable name and unit", () => {
    expect(cleanBillName("2  NEXITO 10 TAB  AB1234 09/27  10  9.00  90.00")).toEqual({
      name: "Nexito 10",
      unit: "tablet",
      batch: "AB1234",
      expiry: "09/27",
    });
    expect(cleanBillName("1 ROSUVAS 10MG TAB 15 12.00 180.00")).toEqual({ name: "Rosuvas 10mg", unit: "tablet" });
    expect(cleanBillName("3 ASCORIL LS SYP 1 118.00 118.00")).toEqual({ name: "Ascoril LS", unit: "ml" });
    expect(cleanBillName("4 [1500] RABEPRAZOLE 20MG CAP 10 1.10 11.00").unit).toBe("capsule");
  });

  it("keeps every billed medicine, including unknown ones, with a name for the sheet and FHIR", () => {
    const text = "SHREE MEDICALS\nSr Item Qty Rate Amount\n1 ROSUVAS 10MG TAB 15 12.00 180.00\n2 TELMA 40 TAB 30 8.00 240.00\n3 NEXITO 10 TAB 10 9.00 90.00";
    const bill = parseBillText(text, localRegistry);
    const { items } = reconcileBillOnly(bill.lines);
    expect(items.map((i) => itemLabel(i).name)).toEqual(["Rosuvas 10mg", "Telma 40", "Nexito 10"]);
    expect(items[0].flags.map((f) => f.code)).toContain("UNMATCHED_NAME");
    expect(items[0].needsConfirmation).toBe(true);
    const bundle = buildPrescriptionBundle({ items }) as { entry: { resource: { resourceType: string; medicationCodeableConcept?: { text: string } } }[] };
    const meds = bundle.entry.filter((e) => e.resource.resourceType === "MedicationRequest");
    expect(meds).toHaveLength(3);
    expect(meds[0].resource.medicationCodeableConcept?.text).toMatch(/Rosuvas 10mg \(not in local drug registry/);
  });
});

describe("AI bill-line hints", () => {
  it("never pairs a prescribed medicine with a different, unrecognised bill line", () => {
    const text = "SHREE MEDICALS\nSr Item Qty Rate Amount\n1 TELMA 40 TAB 30 8.00 240.00\n2 NEXITO 10 TAB 10 9.00 90.00";
    const bill = parseBillText(text, localRegistry).lines;
    const rx: RxReadResult = {
      provider: "mock",
      warnings: [],
      items: [
        { brandRead: "Telma 40", pattern: "1-0-0", durationDays: 30, matchedBillIndex: 0, confidence: { brand: 0.95, dose: 0.95, duration: 0.95 } },
        // Wrong hint: Atorva 10 pointed at the Nexito line.
        { brandRead: "Atorva 10", pattern: "0-0-1", durationDays: 30, matchedBillIndex: 1, confidence: { brand: 0.95, dose: 0.95, duration: 0.95 } },
      ],
    };
    const { items } = reconcile(bill, rx);
    const atorva = items.find((i) => i.drugId === "atorva-10")!;
    expect(atorva.dispensed).toBeNull();
    expect(atorva.flags.map((f) => f.code)).toContain("NOT_BILLED");
    const nexito = items.find((i) => itemLabel(i).name === "Nexito 10")!;
    expect(nexito).toBeDefined();
    expect(nexito.flags.map((f) => f.code)).toContain("NOT_PRESCRIBED");
  });
});

describe("syrups", () => {
  const syrup = localRegistry.get("ascoril-ls-syrup")!;
  const base = { ...EMPTY_SCHEDULE, morning: 1, afternoon: 1, night: 1, durationDays: 10 };
  it("counts bottles from ml per dose and bottle size", () => {
    // 10 ml x 3 x 10 days = 300 ml -> 3 bottles of 100 ml; with 1 bottle it runs out on day 4.
    const s = { ...base, amountPerIntake: 10 };
    expect(expectedQuantity(s, syrup)).toBe(3);
    expect(runsOutOnDay(s, 1, syrup)).toBe(4);
  });
  it("asks for the ml per dose before checking the quantity", () => {
    expect(expectedQuantity(base, syrup)).toBeNull();
  });
});
