/**
 * Rebuilds printed lines from the positioned text runs inside a PDF page
 * (pdf.js `getTextContent()`), so an e-bill PDF can be parsed exactly like
 * OCR output, without the errors that OCR adds.
 */

export interface PositionedText {
  str: string;
  /** Left edge, PDF units. */
  x: number;
  /** Baseline, PDF units (larger = higher on the page). */
  y: number;
  width?: number;
}

/** Group runs whose baselines are within `tolerance` units into one line, read left to right. */
export function linesFromTextItems(items: PositionedText[], tolerance = 3): string[] {
  const runs = items.filter((i) => i.str.trim() !== "");
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PositionedText[][] = [];
  for (const run of sorted) {
    const line = lines.find((l) => Math.abs(l[0].y - run.y) <= tolerance);
    if (line) line.push(run);
    else lines.push([run]);
  }
  return lines
    .sort((a, b) => b[0].y - a[0].y)
    .map((line) =>
      line
        .sort((a, b) => a.x - b.x)
        .reduce((text, run, i, arr) => {
          if (i === 0) return run.str;
          const prev = arr[i - 1];
          const prevEnd = prev.x + (prev.width ?? 0);
          // Keep column gaps visible (two spaces), as OCR output does.
          const gap = run.x - prevEnd;
          const sep = text.endsWith(" ") || run.str.startsWith(" ") ? "" : gap > 6 ? "  " : " ";
          return text + sep + run.str;
        }, "")
        .replace(/[ \t]+$/g, ""),
    )
    .filter((l) => l.trim() !== "");
}

/** Enough real words to trust the PDF's own text instead of OCR. */
export function hasUsefulText(text: string): boolean {
  return (text.match(/[A-Za-z]{3,}/g) ?? []).length >= 5;
}
