#!/usr/bin/env node
/**
 * Generates the synthetic sample documents shown in the demo, rendered to look
 * like phone photos of real paper:
 *   public/samples/caseN-bill.jpg — photographed thermal pharmacy GST bill
 *   public/samples/caseN-rx.jpg   — photographed handwritten prescription pad
 *
 * Everything is FICTIONAL (pharmacy, doctor, patient, registration numbers)
 * and carries a "SPECIMEN" stamp plus a faint "SYNTHETIC SAMPLE" watermark.
 * Real prescriptions found online are NOT used: they contain real people's
 * health data and belong to their owners.
 *
 * Content comes from data/sample_cases.json so images and demo logic never
 * drift. The JPGs are committed, so `npm run dev` works without this script.
 * Re-run with `npm run generate:samples` after editing cases.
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

function registerFont(pkg, file, family) {
  GlobalFonts.registerFromPath(join(dirname(require.resolve(`${pkg}/package.json`)), file), family);
}
registerFont("@expo-google-fonts/courier-prime", "400Regular/CourierPrime_400Regular.ttf", "Courier Prime");
registerFont("@expo-google-fonts/courier-prime", "700Bold/CourierPrime_700Bold.ttf", "Courier Prime Bold");
registerFont("@expo-google-fonts/inter", "400Regular/Inter_400Regular.ttf", "Inter");
registerFont("@expo-google-fonts/inter", "700Bold/Inter_700Bold.ttf", "Inter Bold");
registerFont("@expo-google-fonts/homemade-apple", "400Regular/HomemadeApple_400Regular.ttf", "Homemade Apple");
registerFont("@expo-google-fonts/la-belle-aurore", "400Regular/LaBelleAurore_400Regular.ttf", "La Belle Aurore");
registerFont("@expo-google-fonts/cedarville-cursive", "400Regular/CedarvilleCursive_400Regular.ttf", "Cedarville Cursive");
registerFont("@expo-google-fonts/reenie-beanie", "400Regular/ReenieBeanie_400Regular.ttf", "Reenie Beanie");
registerFont("@expo-google-fonts/dawning-of-a-new-day", "400Regular/DawningofaNewDay_400Regular.ttf", "Dawning of a New Day");

const cases = JSON.parse(readFileSync(join(root, "data/sample_cases.json"), "utf8"));
const outDir = join(root, "public/samples");
mkdirSync(outDir, { recursive: true });

// ------------------------------------------------------------------ helpers

/** Deterministic PRNG so regenerated images are byte-stable. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function paperTexture(ctx, w, h, rand, base) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = `rgba(${90 + rand() * 60},${80 + rand() * 50},${60 + rand() * 40},${0.04 * rand()})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1);
  }
}

/** Ballpoint handwriting: per-glyph jitter in size, baseline, rotation and ink pressure. */
function handwrite(ctx, text, x, y, o) {
  const { font, size, rand, slope = 0, jitter = 1, ink = [24, 42, 120] } = o;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(slope);
  let cx = 0;
  let drift = 0;
  for (const ch of text) {
    const s = size * (1 + (rand() - 0.5) * 0.1 * jitter);
    ctx.font = `${s}px "${font}"`;
    const w = ctx.measureText(ch).width;
    drift += (rand() - 0.5) * size * 0.015 * jitter;
    ctx.save();
    ctx.translate(cx, drift + (rand() - 0.5) * size * 0.05 * jitter);
    ctx.rotate((rand() - 0.5) * 0.07 * jitter);
    const a = 0.72 + rand() * 0.28;
    ctx.fillStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${a})`;
    ctx.fillText(ch, 0, 0);
    if (rand() < 0.35) {
      // heavier pen pressure on some strokes
      ctx.strokeStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${a * 0.5})`;
      ctx.lineWidth = 0.6;
      ctx.strokeText(ch, 0.3, 0.2);
    }
    ctx.restore();
    cx += w * (0.96 + (rand() - 0.5) * 0.08);
  }
  ctx.restore();
  return cx;
}

function scribble(ctx, x, y, w, rand, ink = "rgba(24,42,120,0.85)") {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  const n = 10;
  for (let k = 0; k < n; k++) {
    const x0 = x + (k * w) / n;
    ctx.bezierCurveTo(x0 + 8, y - 34 * rand(), x0 + 16, y + 26 * rand(), x0 + w / n, y - 8 + 16 * rand());
  }
  ctx.moveTo(x - 10, y + 16);
  ctx.quadraticCurveTo(x + w / 2, y + 4 + 10 * rand(), x + w + 20, y + 12);
  ctx.stroke();
  ctx.restore();
}

function stamp(ctx, x, y, lines, rand, angle = -0.2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = '26px "Inter Bold"';
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 36;
  const h = lines.length * 34 + 20;
  const s = createCanvas(Math.ceil(w) + 4, Math.ceil(h) + 4);
  const sctx = s.getContext("2d");
  sctx.strokeStyle = "#b3261e";
  sctx.fillStyle = "#b3261e";
  sctx.lineWidth = 4;
  sctx.font = '26px "Inter Bold"';
  sctx.strokeRect(2, 2, w, h);
  sctx.lineWidth = 1.5;
  sctx.strokeRect(8, 8, w - 12, h - 12);
  lines.forEach((l, i) => sctx.fillText(l, 20, 42 + i * 34));
  // worn rubber-stamp texture
  sctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 380; i++) sctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 1 + rand() * 2);
  ctx.globalAlpha = 0.65;
  ctx.drawImage(s, 0, 0);
  ctx.restore();
}

function faintWatermark(ctx, w, h) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.font = `${Math.round(w / 11)}px "Inter Bold"`;
  ctx.fillStyle = "rgba(180, 30, 30, 0.07)";
  ctx.textAlign = "center";
  ctx.fillText("SYNTHETIC SAMPLE", 0, 0);
  ctx.restore();
}

/** Place a flat paper canvas into a "phone photo": desk, tilt, shadow, light falloff, grain. */
function photograph(paper, rand, { outW, outH, angle, shear, desk, blur = 0.6 }) {
  const c = createCanvas(outW, outH);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, outW, outH);
  g.addColorStop(0, desk[0]);
  g.addColorStop(1, desk[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, outW, outH);
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = `rgba(0,0,0,${0.03 + rand() * 0.04})`;
    ctx.lineWidth = 1 + rand() * 2;
    const y = rand() * outH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(outW * 0.3, y + (rand() - 0.5) * 30, outW * 0.7, y + (rand() - 0.5) * 30, outW, y + (rand() - 0.5) * 20);
    ctx.stroke();
  }
  const scale = Math.min((outW * 0.9) / paper.width, (outH * 0.92) / paper.height);
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(angle);
  ctx.transform(1, shear, -shear * 0.6, 1, 0, 0);
  ctx.scale(scale, scale);
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetX = 14;
  ctx.shadowOffsetY = 18;
  ctx.drawImage(paper, -paper.width / 2, -paper.height / 2);
  ctx.restore();
  // uneven lighting
  const light = ctx.createRadialGradient(outW * 0.35, outH * 0.25, outW * 0.1, outW * 0.5, outH * 0.5, outW * 0.95);
  light.addColorStop(0, "rgba(255,255,240,0.10)");
  light.addColorStop(1, "rgba(0,0,0,0.32)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, outW, outH);
  // sensor grain
  for (let i = 0; i < outW * outH * 0.02; i++) {
    const v = rand() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.035 * rand()})`;
    ctx.fillRect(rand() * outW, rand() * outH, 1, 1);
  }
  // slight lens softness
  const soft = createCanvas(outW, outH);
  const sctx = soft.getContext("2d");
  sctx.filter = `blur(${blur}px)`;
  sctx.drawImage(c, 0, 0);
  return soft;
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
  L(c.pharmacy.address, "normal", "center");
  L(`Ph: ${c.pharmacy.phone}  GSTIN: ${c.pharmacy.gstin}`, "normal", "center");
  L(`DL No: ${c.pharmacy.dlNo}`, "normal", "center");
  L("TAX INVOICE", "bold", "center");
  L(`Bill No: ${c.pharmacy.billNo}     Date: ${c.pharmacy.date}`);
  L(`Patient: ${c.patient.name}    Ph: ${c.patient.phone}`);
  L(`${c.doctor.name}    Reg No: ${c.doctor.regNo}`);
  L("-".repeat(58));
  L(`${pad("SN", 3)}${pad("ITEM", 22)}${pad("BATCH", 8)}${pad("EXP", 6)}${lpad("QTY", 4)}${lpad("RATE", 7)}${lpad("AMT", 8)}`, "bold");
  L("-".repeat(58));
  let total = 0;
  c.billItems.forEach((it, i) => {
    const amt = it.qty * it.rate;
    total += amt;
    const cols = `${pad(it.batch, 8)}${pad(it.exp, 6)}${lpad(String(it.qty), 4)}${lpad(it.rate.toFixed(2), 7)}${lpad(amt.toFixed(2), 8)}`;
    if (it.printed.length > 21) {
      L(`${pad(String(i + 1), 3)}${it.printed}`);
      L(`${pad("", 25)}${cols}`);
    } else {
      L(`${pad(String(i + 1), 3)}${pad(it.printed, 22)}${cols}`);
    }
  });
  L("-".repeat(58));
  L(`${pad("TOTAL (MRP incl. GST)", 44)}${lpad(total.toFixed(2), 14)}`, "bold");
  L("-".repeat(58));
  L(isJA ? "Jan Aushadhi - quality generic medicines" : "Get well soon. Thank you!", "normal", "center");
  L("Goods once sold will not be taken back.", "normal", "center");

  const H = 90 + lines.length * lineH + 90;
  const paper = createCanvas(W, H);
  const ctx = paper.getContext("2d");
  // torn top/bottom edges
  ctx.beginPath();
  ctx.moveTo(0, 6);
  for (let x = 0; x <= W; x += 12) ctx.lineTo(x, 2 + rand() * 8);
  ctx.lineTo(W, H - 6);
  for (let x = W; x >= 0; x -= 12) ctx.lineTo(x, H - 2 - rand() * 8);
  ctx.closePath();
  ctx.clip();
  paperTexture(ctx, W, H, rand, "#f7f5ee");
  const curl = ctx.createLinearGradient(0, 0, W, 0);
  curl.addColorStop(0, "rgba(0,0,0,0.12)");
  curl.addColorStop(0.08, "rgba(0,0,0,0)");
  curl.addColorStop(0.9, "rgba(0,0,0,0)");
  curl.addColorStop(1, "rgba(0,0,0,0.14)");
  ctx.fillStyle = curl;
  ctx.fillRect(0, 0, W, H);

  let y = 70;
  const fadeBand = 0.35 + rand() * 0.3; // a band of faded thermal print
  for (const ln of lines) {
    const faded = Math.abs(y / H - fadeBand) < 0.06 ? 0.72 : 0.95;
    ctx.fillStyle = `rgba(20,20,22,${faded - rand() * 0.08})`;
    ctx.font = ln.style === "bold" ? '24px "Courier Prime Bold"' : '22px "Courier Prime"';
    ctx.textAlign = ln.align === "center" ? "center" : "left";
    ctx.fillText(ln.text, ln.align === "center" ? W / 2 : 28, y);
    y += lineH;
  }
  // fold creases
  for (const fy of [H * (0.32 + rand() * 0.05), H * (0.66 + rand() * 0.05)]) {
    const crease = ctx.createLinearGradient(0, fy - 8, 0, fy + 8);
    crease.addColorStop(0, "rgba(0,0,0,0)");
    crease.addColorStop(0.45, "rgba(0,0,0,0.10)");
    crease.addColorStop(0.55, "rgba(255,255,255,0.35)");
    crease.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = crease;
    ctx.fillRect(0, fy - 8, W, 16);
  }
  faintWatermark(ctx, W, H);
  stamp(ctx, W - 300, H - 118, ["SPECIMEN", "FICTIONAL BILL"], rand, -0.12);

  const photo = photograph(paper, rand, {
    outW: 1200,
    outH: Math.round(Math.max(1400, H * 1.35)),
    angle: (rand() - 0.5) * 0.04,
    shear: (rand() - 0.5) * 0.015,
    desk: ["#6e5a48", "#3e3228"],
    blur: 0.25,
  });
  return photo.toBuffer("image/jpeg", 86);
}

// ------------------------------------------------------------------ prescription
function drawRx(c, idx) {
  const rand = rng(2000 + idx);
  const W = 1000;
  const H = 1400;
  const paper = createCanvas(W, H);
  const ctx = paper.getContext("2d");
  paperTexture(ctx, W, H, rand, "#fbf8ef");

  // ---- printed pad
  const maroon = "#7a1f2b";
  ctx.fillStyle = maroon;
  ctx.beginPath();
  ctx.arc(86, 96, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fbf8ef";
  ctx.fillRect(80, 70, 12, 52);
  ctx.fillRect(60, 90, 52, 12);
  ctx.fillStyle = maroon;
  ctx.font = '38px "Inter Bold"';
  ctx.fillText(c.doctor.name, 150, 84);
  ctx.font = '20px "Inter"';
  ctx.fillStyle = "#3b3b3b";
  ctx.fillText(c.doctor.qualification, 150, 114);
  ctx.fillText(`Reg. No. ${c.doctor.regNo}`, 150, 142);
  ctx.textAlign = "right";
  ctx.font = '22px "Inter Bold"';
  ctx.fillStyle = maroon;
  ctx.fillText(c.doctor.clinic, W - 40, 78);
  ctx.font = '18px "Inter"';
  ctx.fillStyle = "#3b3b3b";
  ctx.fillText(c.doctor.address, W - 40, 108);
  ctx.fillText(`Ph: ${c.doctor.phone}`, W - 40, 136);
  ctx.textAlign = "left";
  ctx.fillStyle = maroon;
  ctx.fillRect(40, 166, W - 80, 4);
  ctx.fillRect(40, 174, W - 80, 1.5);

  ctx.fillStyle = "#444";
  ctx.font = '21px "Inter"';
  ctx.fillText("Name", 48, 226);
  ctx.fillText("Age / Sex", 610, 226);
  ctx.fillText("Date", 610, 274);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  for (const [x1, x2, yy] of [
    [110, 590, 230],
    [710, 955, 230],
    [665, 955, 278],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x1, yy);
    ctx.lineTo(x2, yy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // printed Rx symbol
  ctx.fillStyle = maroon;
  ctx.font = '66px "Inter Bold"';
  ctx.fillText("R", 48, 450);
  ctx.strokeStyle = maroon;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(78, 432);
  ctx.lineTo(108, 466);
  ctx.moveTo(108, 432);
  ctx.lineTo(80, 466);
  ctx.stroke();
  // printed footer
  ctx.fillStyle = maroon;
  ctx.fillRect(40, H - 92, W - 80, 1.5);
  ctx.font = '17px "Inter"';
  ctx.fillStyle = "#555";
  ctx.fillText("Timings: 10 am – 1 pm, 6 pm – 9 pm  ·  Sunday closed  ·  Not valid for medico-legal purposes", 48, H - 62);

  // ---- handwriting on its own ink layer
  const ink = createCanvas(W, H);
  const ictx = ink.getContext("2d");
  const font = c.handwriting ?? "Homemade Apple";
  const big = font === "Homemade Apple" ? 33 : 44;
  const hw = (text, x, y, size = big, f = font, slope = (rand() - 0.5) * 0.03) =>
    handwrite(ictx, text, x, y, { font: f, size, rand, slope, jitter: 1 });

  hw(c.patient.name, 128, 222, big * 0.95);
  hw(`${c.patient.age} / ${c.patient.sex}`, 730, 222, 40, "Reenie Beanie");
  hw(c.pharmacy.date, 690, 270, 40, "Reenie Beanie");

  if (c.rxNotes) {
    hw(c.rxNotes.complaints, 60, 330, 40, "Dawning of a New Day", -0.01);
    hw(c.rxNotes.vitals, 600, 428, 32, "Reenie Beanie", -0.02);
    const dxW = hw(c.rxNotes.diagnosis, 60, 376, 40, "Dawning of a New Day", -0.015);
    ictx.strokeStyle = "rgba(24,42,120,0.7)";
    ictx.lineWidth = 2;
    ictx.beginPath();
    ictx.moveTo(60, 388);
    ictx.quadraticCurveTo(60 + dxW / 2, 394, 60 + dxW, 386);
    ictx.stroke();
  }

  let y = 530;
  // Fit up to ~5 medicines above the advice line.
  const step = Math.min(148, Math.floor(600 / Math.max(1, c.rxLines.length)));
  const sigX = [];
  c.rxLines.forEach((ln, i) => {
    const x0 = 120 + (rand() - 0.5) * 20;
    const slope = (rand() - 0.5) * 0.05 - 0.015;
    const short = ln.text.replace(/^Tab\.\s*/, "T. ").replace(/^Cap\.\s*/, "Cap ").replace(/^Syp\.\s*/, "Syp ");
    const w = hw(`${i + 1}. ${short}`, x0, y, big, font, slope);
    const sx = Math.max(650, x0 + w + 40);
    sigX.push(sx);
    hw(ln.sig.replace(/\s*-\s*/g, " - "), sx, y + 6, 46, "Reenie Beanie", slope);
    const second = [ln.duration.replace("days", "d").replace("x 1 month", "x 1 mth"), ln.note].filter(Boolean).join("   ");
    if (second) hw(second, x0 + 60, y + 56, 40, "Reenie Beanie", slope * 0.6);
    y += step;
  });

  hw("Adv:", 60, y + 20, big * 0.9, font);
  hw(c.rxAdvice, 175, y + 20, 34, "Dawning of a New Day", -0.01);
  scribble(ictx, 700, H - 180, 200, rand);

  // ink skips, then lay the ink onto the paper like ballpoint on paper
  ictx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 1600; i++) ictx.fillRect(rand() * W, rand() * H, 1.2, 1.2);
  ictx.globalCompositeOperation = "source-over";
  ctx.save();
  ctx.filter = "blur(0.35px)";
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(ink, 0, 0);
  ctx.restore();

  faintWatermark(ctx, W, H);
  stamp(ctx, 70, H - 200, ["SPECIMEN · FICTIONAL", "NOT A VALID PRESCRIPTION"], rand, -0.08);

  const photo = photograph(paper, rand, {
    outW: 1100,
    outH: 1480,
    angle: (rand() - 0.5) * 0.05,
    shear: (rand() - 0.5) * 0.03,
    desk: ["#8a8f94", "#4d5257"],
  });
  return photo.toBuffer("image/jpeg", 86);
}

cases.forEach((c, i) => {
  const n = i + 1;
  writeFileSync(join(outDir, `case${n}-bill.jpg`), drawBill(c, n));
  writeFileSync(join(outDir, `case${n}-rx.jpg`), drawRx(c, n));
  console.log(`✓ case${n}: ${c.title}`);
});
console.log(`Sample images written to ${outDir}`);
