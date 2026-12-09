import { describe, expect, it } from "vitest";
import { jsPDF } from "jspdf";
import { parseBillText } from "@/lib/bill-parser";
import { hasUsefulText, linesFromTextItems } from "@/lib/pdf-text";
import { localRegistry, sampleCases } from "@/lib/registry";

describe("PDF bills", () => {
  it("groups positioned text runs into lines, top to bottom, left to right", () => {
    const lines = linesFromTextItems([
      { str: "15", x: 300, y: 700.5, width: 10 },
      { str: "TELMA 40 TAB", x: 40, y: 701, width: 70 },
      { str: "SHREE MEDICALS", x: 40, y: 760, width: 90 },
      { str: "", x: 0, y: 650 },
    ]);
    expect(lines).toEqual(["SHREE MEDICALS", "TELMA 40 TAB  15"]);
  });

  it("ignores PDFs whose text is just noise (scans)", () => {
    expect(hasUsefulText("12 34 /")).toBe(false);
    expect(hasUsefulText("TELMA TAB GLYCOMET TAB ATORVA TAB")).toBe(true);
  });

  it.each(sampleCases.map((c) => [c.id, c] as const))("reads every medicine from an e-bill PDF (%s)", async (_id, c) => {
    // Build a text PDF like a pharmacy's e-bill, then extract it the way the app does.
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    doc.setFont("courier", "normal");
    doc.setFontSize(9);
    c.precomputedBillOcr.split("\n").forEach((line, i) => doc.text(line, 36, 48 + i * 12));
    const data = new Uint8Array(doc.output("arraybuffer"));

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data, standardFontDataUrl: "node_modules/pdfjs-dist/standard_fonts/" });
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const runs = content.items
      .filter((i): i is (typeof content.items)[number] & { str: string; transform: number[]; width: number } => "str" in i)
      .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width }));
    const text = linesFromTextItems(runs).join("\n");
    await task.destroy();

    const expected = parseBillText(c.precomputedBillOcr, localRegistry).lines.map((l) => [l.drugId, l.qty]);
    const fromPdf = parseBillText(text, localRegistry).lines.map((l) => [l.drugId, l.qty]);
    expect(fromPdf).toEqual(expected);
    expect(fromPdf.every(([id]) => id)).toBe(true);
  });
});
