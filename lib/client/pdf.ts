"use client";

/**
 * Turns the on-screen medicine sheet into a real, downloadable A4 PDF.
 *
 * Each block marked [data-pdf-block] (header, one per medicine, footer) is
 * rendered to an image by the browser itself — so Hindi, Bengali, Tamil,
 * Telugu and Marathi text is shaped correctly — and placed on A4 pages
 * without splitting a medicine across two pages.
 */
export async function downloadSheetPdf(root: HTMLElement, filename: string): Promise<void> {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-pdf-block]"));
  if (!blocks.length) throw new Error("Nothing to export");

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const pageW = 210;
  const pageH = 297;
  const margin = 10;
  const contentW = pageW - margin * 2;
  let y = margin;

  for (const block of blocks) {
    const rect = block.getBoundingClientRect();
    const img = await toJpeg(block, { pixelRatio: 2, quality: 0.92, backgroundColor: "#ffffff" });
    const h = (contentW * rect.height) / rect.width;
    if (y + h > pageH - margin && y > margin) {
      pdf.addPage();
      y = margin;
    }
    pdf.addImage(img, "JPEG", margin, y, contentW, Math.min(h, pageH - margin * 2));
    y += h + 3;
  }

  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setTextColor(120);
    pdf.text(`${i} / ${pages}`, pageW - margin, pageH - 5, { align: "right" });
  }
  pdf.save(filename);
}
