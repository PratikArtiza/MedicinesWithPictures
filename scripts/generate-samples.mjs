#!/usr/bin/env node
/**
 * Generates the synthetic sample documents shown in the demo:
 *   public/samples/caseN-bill.png  — thermal-printed pharmacy GST bill
 *   public/samples/caseN-rx.png    — handwritten-style doctor prescription
 *
 * Everything is FICTIONAL and watermarked "SYNTHETIC SAMPLE". Content comes
 * from data/sample_cases.json so the images and the demo logic never drift.
 *
 * The PNGs are committed to the repo, so `npm run dev` works without running
 * this script. Re-run with `npm run generate:samples` after editing cases.
 * Requires the optional dev dependency @napi-rs/canvas (prebuilt binaries).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

let canvasMod;
try {
  canvasMod = await import("@napi-rs/canvas");
} catch {
  console.error(
    "@napi-rs/canvas is not installed. Run `npm install` (it is a dev dependency) and try again.\n" +
      "The committed images in public/samples/ already work, so this step is optional.",
  );
  process.exit(1);
}
const { createCanvas, GlobalFonts } = canvasMod;

function font(pkg, file) {
  return join(dirname(require.resolve(`${pkg}/package.json`)), file);
}
GlobalFonts.registerFromPath(font("@expo-google-fonts/courier-prime", "400Regular/CourierPrime_400Regular.ttf"), "Courier Prime");
GlobalFonts.registerFromPath(font("@expo-google-fonts/courier-prime", "700Bold/CourierPrime_700Bold.ttf"), "Courier Prime Bold");
GlobalFonts.registerFromPath(font("@expo-google-fonts/inter", "400Regular/Inter_400Regular.ttf"), "Inter");
GlobalFonts.registerFromPath(font("@expo-google-fonts/inter", "700Bold/Inter_700Bold.ttf"), "Inter Bold");
GlobalFonts.registerFromPath(font("@expo-google-fonts/kalam", "400Regular/Kalam_400Regular.ttf"), "Kalam");
GlobalFonts.registerFromPath(font("@expo-google-fonts/caveat", "500Medium/Caveat_500Medium.ttf"), "Caveat");

const cases = JSON.parse(readFileSync(join(root, "data/sample_cases.json"), "utf8"));
const outDir = join(root, "public/samples");
mkdirSync(outDir, { recursive: true });

// Deterministic PRNG so regenerated images are identical.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function watermark(ctx, w, h, text) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 7);
  ctx.font = `700 ${Math.round(w / 15)}px "Inter Bold"`;
  ctx.fillStyle = "rgba(200, 30, 30, 0.13)";
  ctx.textAlign = "center";
  for (let y = -h; y <= h; y += Math.round(w / 3.2)) ctx.fillText(text, 0, y);
  ctx.restore();
}

function speckle(ctx, w, h, rand, n, alpha) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = `rgba(60,60,60,${alpha * rand()})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 1.5, 1 + rand() * 1.5);
  }
}

const pad = (s, n) => (s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length));
const lpad = (s, n) => (s.length >= n ? s.slice(0, n) : " ".repeat(n - s.length) + s);

// ------------------------------------------------------------------ bill
function drawBill(c, idx) {
  const rand = rng(1000 + idx);
  const isJA = c.id.includes("janaushadhi");
  const W = 860;
  const lineH = 30;
  const lines = [];
  const L = (text, style = "normal", align = "left") => lines.push({ text, style, align });

  L(c.pharmacy.name, "bold", "center");
  L(isJA ? "** SYNTHETIC SAMPLE - NOT ISSUED BY PMBI **" : "** SYNTHETIC SAMPLE - FICTIONAL **", "normal", "center");
  L(c.pharmacy.address, "normal", "center");
  L(`Ph: ${c.pharmacy.phone}  GSTIN: ${c.pharmacy.gstin}`, "normal", "center");
  L(`DL No: ${c.pharmacy.dlNo}`, "normal", "center");
  L("TAX INVOICE", "bold", "center");
  L(`Bill No: ${c.pharmacy.billNo}     Date: ${c.pharmacy.date}`);
  L(`Patient: ${c.patient.name}    Ph: ${c.patient.phone}`);
  L(`${c.doctor.name}    Reg No: ${c.doctor.regNo}`);
  L("-".repeat(57));
  L(`${pad("SN", 3)}${pad("ITEM", 22)}${pad("BATCH", 8)}${pad("EXP", 6)}${lpad("QTY", 4)}${lpad("RATE", 6)}${lpad("AMT", 8)}`, "bold");
  L("-".repeat(57));
  let total = 0;
  c.billItems.forEach((it, i) => {
    const amt = it.qty * it.rate;
    total += amt;
    const name = it.printed;
    if (name.length > 21) {
      L(`${pad(String(i + 1), 3)}${name}`);
      L(`${pad("", 25)}${pad(it.batch, 8)}${pad(it.exp, 6)}${lpad(String(it.qty), 4)}${lpad(it.rate.toFixed(2), 6)}${lpad(amt.toFixed(2), 8)}`);
    } else {
      L(`${pad(String(i + 1), 3)}${pad(name, 22)}${pad(it.batch, 8)}${pad(it.exp, 6)}${lpad(String(it.qty), 4)}${lpad(it.rate.toFixed(2), 6)}${lpad(amt.toFixed(2), 8)}`);
    }
  });
  L("-".repeat(57));
  L(`${pad("TOTAL (MRP incl. GST)", 43)}${lpad(total.toFixed(2), 14)}`, "bold");
  L("-".repeat(57));
  L(isJA ? "Jan Aushadhi - quality generic medicines" : "Get well soon. Thank you!", "normal", "center");
  L("This document is a fictional demo sample.", "normal", "center");

  const H = 70 + lines.length * lineH + 60;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  // Thermal paper: warm white with a faint vertical fade.
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, "#f3f1ea");
  g.addColorStop(0.5, "#fbfaf5");
  g.addColorStop(1, "#f1efe7");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, rand, 900, 0.25);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((rand() - 0.5) * 0.012);
  ctx.translate(-W / 2, -H / 2);
  let y = 60;
  for (const ln of lines) {
    const fade = 0.75 + rand() * 0.25; // uneven thermal print density
    ctx.fillStyle = `rgba(25,25,25,${fade})`;
    ctx.font = ln.style === "bold" ? '24px "Courier Prime Bold"' : '22px "Courier Prime"';
    ctx.textAlign = ln.align === "center" ? "center" : "left";
    ctx.fillText(ln.text, ln.align === "center" ? W / 2 : 28, y);
    y += lineH;
  }
  ctx.restore();
  watermark(ctx, W, H, "SYNTHETIC SAMPLE");
  return canvas.toBuffer("image/png");
}

// ------------------------------------------------------------------ prescription
function drawRx(c, idx) {
  const rand = rng(2000 + idx);
  const W = 1000;
  const H = 1360;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffefb";
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, rand, 500, 0.12);

  // Printed letterhead
  ctx.fillStyle = "#0f5e7a";
  ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = "#ffffff";
  ctx.font = '40px "Inter Bold"';
  ctx.fillText(c.doctor.name, 48, 62);
  ctx.font = '22px "Inter"';
  ctx.fillText(`${c.doctor.qualification}   ·   Reg. No: ${c.doctor.regNo}`, 48, 98);
  ctx.fillText(`${c.doctor.clinic}, ${c.doctor.address}   ·   ${c.doctor.phone}`, 48, 130);
  ctx.fillStyle = "#b42318";
  ctx.font = '16px "Inter Bold"';
  ctx.fillText("SYNTHETIC SAMPLE — FICTIONAL DOCTOR & PATIENT — NOT A VALID PRESCRIPTION", 48, 178);

  // Patient line (printed labels, handwritten values)
  const ink = "#1d3c8f";
  ctx.fillStyle = "#333";
  ctx.font = '22px "Inter"';
  ctx.fillText("Name:", 48, 236);
  ctx.fillText("Age/Sex:", 600, 236);
  ctx.fillText("Date:", 600, 284);
  ctx.strokeStyle = "#c9c9c9";
  ctx.lineWidth = 1;
  for (const [x1, x2, yy] of [[120, 580, 240], [700, 950, 240], [665, 950, 288]]) {
    ctx.beginPath();
    ctx.moveTo(x1, yy);
    ctx.lineTo(x2, yy);
    ctx.stroke();
  }
  const hand = (text, x, y, size = 40, family = "Kalam", rot = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot + (rand() - 0.5) * 0.03);
    ctx.fillStyle = ink;
    ctx.font = `${size}px "${family}"`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  hand(c.patient.name, 130, 234, 36);
  hand(`${c.patient.age} / ${c.patient.sex}`, 710, 234, 36);
  hand(c.pharmacy.date, 675, 282, 34);

  // Rx symbol
  ctx.fillStyle = "#0f5e7a";
  ctx.font = '72px "Inter Bold"';
  ctx.fillText("Rx", 48, 390);

  // Medicine lines
  let y = 460;
  c.rxLines.forEach((ln, i) => {
    const jitterX = (rand() - 0.5) * 18;
    const slope = (rand() - 0.5) * 0.04 - 0.012;
    const label = `${i + 1})  ${ln.text}`;
    hand(label, 70 + jitterX, y, 46, "Kalam", slope);
    ctx.font = '46px "Kalam"';
    const sigX = Math.max(620, 70 + jitterX + ctx.measureText(label).width + 50);
    hand(ln.sig, sigX, y + 4, 48, "Caveat", slope);
    const second = [ln.duration, ln.note].filter(Boolean).join("   ");
    if (second) hand(second, 130 + jitterX, y + 58, 40, "Caveat", slope);
    y += 150;
  });

  // Advice & signature
  hand("Adv:", 70, y + 10, 40, "Kalam");
  hand(c.rxAdvice, 160, y + 10, 34, "Caveat");
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const sx = 700;
  const sy = H - 170;
  ctx.moveTo(sx, sy);
  for (let k = 0; k < 9; k++) {
    ctx.bezierCurveTo(sx + k * 24 + 10, sy - 40 * rand(), sx + k * 24 + 18, sy + 30 * rand(), sx + (k + 1) * 24, sy - 6 + 12 * rand());
  }
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#333";
  ctx.font = '20px "Inter"';
  ctx.fillText("Signature (fictional)", 720, H - 120);

  watermark(ctx, W, H, "SYNTHETIC SAMPLE");
  return canvas.toBuffer("image/png");
}

cases.forEach((c, i) => {
  const n = i + 1;
  writeFileSync(join(outDir, `case${n}-bill.png`), drawBill(c, n));
  writeFileSync(join(outDir, `case${n}-rx.png`), drawRx(c, n));
  console.log(`✓ case${n}: ${c.title}`);
});
console.log(`Sample images written to ${outDir}`);
