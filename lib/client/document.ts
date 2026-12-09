import { hasUsefulText, linesFromTextItems, type PositionedText } from "@/lib/pdf-text";

/**
 * A document the user added: a photo, or a PDF converted on this device into
 * one image (for viewing, OCR and AI) plus its embedded text, if it has any.
 * Nothing is uploaded.
 */
export interface ImageSource {
  url: string;
  name: string;
  kind?: "image" | "pdf";
  /** Text embedded in a PDF (e-bills usually have it). Used instead of OCR. */
  text?: string;
  /** Pages rendered into `url` and the PDF's total page count. */
  pages?: { used: number; total: number };
}

export const MAX_PDF_PAGES = 3;
const TARGET_WIDTH_PX = 1600;

export function isPdf(file: File): boolean {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

export async function loadDocument(file: File): Promise<ImageSource> {
  if (!isPdf(file)) return { url: URL.createObjectURL(file), name: file.name, kind: "image" };
  return loadPdf(file);
}

async function loadPdf(file: File): Promise<ImageSource> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  try {
    const total = doc.numPages;
    const used = Math.min(total, MAX_PDF_PAGES);
    const canvases: HTMLCanvasElement[] = [];
    const textLines: string[] = [];

    for (let n = 1; n <= used; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, TARGET_WIDTH_PX / base.width) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      canvases.push(canvas);

      const content = await page.getTextContent();
      const runs: PositionedText[] = [];
      for (const item of content.items) {
        if (!("str" in item)) continue;
        runs.push({ str: item.str, x: item.transform[4], y: item.transform[5], width: item.width });
      }
      textLines.push(...linesFromTextItems(runs));
      page.cleanup();
    }

    // Stack the pages into one tall image.
    const width = Math.max(...canvases.map((c) => c.width));
    const gap = 16;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = canvases.reduce((h, c) => h + c.height, 0) + gap * (canvases.length - 1);
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 0, out.width, out.height);
    let y = 0;
    for (const c of canvases) {
      ctx.drawImage(c, 0, y);
      y += c.height + gap;
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      out.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not convert the PDF"))), "image/jpeg", 0.9),
    );
    const text = textLines.join("\n");
    return {
      url: URL.createObjectURL(blob),
      name: file.name,
      kind: "pdf",
      text: hasUsefulText(text) ? text : undefined,
      pages: { used, total },
    };
  } finally {
    await task.destroy();
  }
}

/** A short, user-facing reason a file could not be opened. */
export function documentError(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "PasswordException") return "This PDF is password-protected. Please add a photo or an unlocked PDF.";
  if (name === "InvalidPDFException") return "This file doesn't look like a valid PDF.";
  return "Couldn't open this file. Please try a photo (JPG/PNG) or a PDF.";
}
