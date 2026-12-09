"use client";

/**
 * Browser-side image preparation before anything leaves the device:
 *  - downscale to keep uploads small (faster, cheaper, less data shared)
 *  - optionally black out the top band of a prescription (letterhead and
 *    patient line), a simple, verifiable PII-minimisation step for images.
 */

export interface PreparedImage {
  base64: string;
  mimeType: "image/jpeg";
  dataUrl: string;
  width: number;
  height: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

export async function prepareImage(
  src: string,
  opts: { maxSide?: number; maskTopFraction?: number } = {},
): Promise<PreparedImage> {
  const img = await loadImage(src);
  const maxSide = opts.maxSide ?? 1600;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  if (opts.maskTopFraction && opts.maskTopFraction > 0) {
    const bandH = Math.round(h * opts.maskTopFraction);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, bandH);
    ctx.fillStyle = "#fff";
    ctx.font = `${Math.max(14, Math.round(w / 40))}px sans-serif`;
    ctx.fillText("Redacted on device (DPDP)", 16, Math.min(bandH - 12, 40));
  }
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { dataUrl, base64: dataUrl.split(",")[1], mimeType: "image/jpeg", width: w, height: h };
}

/** Run Tesseract.js OCR entirely in the browser. */
export async function runBrowserOcr(
  src: string,
  onProgress?: (p: number, status: string) => void,
): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  // By default Tesseract.js fetches its engine and language data from a CDN on
  // first use. For offline / sovereign deployments, host those files yourself
  // and point these variables at them (see docs/DEPLOYMENT_GUIDE.md).
  const selfHosted = {
    ...(process.env.NEXT_PUBLIC_TESSERACT_WORKER_PATH ? { workerPath: process.env.NEXT_PUBLIC_TESSERACT_WORKER_PATH } : {}),
    ...(process.env.NEXT_PUBLIC_TESSERACT_CORE_PATH ? { corePath: process.env.NEXT_PUBLIC_TESSERACT_CORE_PATH } : {}),
    ...(process.env.NEXT_PUBLIC_TESSERACT_LANG_PATH ? { langPath: process.env.NEXT_PUBLIC_TESSERACT_LANG_PATH } : {}),
  };
  const worker = await createWorker("eng", 1, {
    ...selfHosted,
    logger: (m: { progress: number; status: string }) => onProgress?.(m.progress, m.status),
  });
  try {
    const { data } = await worker.recognize(src);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
