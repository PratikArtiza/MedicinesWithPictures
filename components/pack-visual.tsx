"use client";

import { useId } from "react";
import type { DoseUnit } from "@/lib/types";

/**
 * Rendered drawing of the side of the pack a patient actually reads: the
 * printed foil on the back of a blister strip, or the label of a syrup bottle
 * or inhaler. It uses a neutral DoseVeda style (not any company's packaging)
 * and prints the batch and expiry from the bill, so the patient can match the
 * strip in their hand. Always ILLUSTRATIVE.
 */

export interface PackInfo {
  name: string;
  /** e.g. "Amoxicillin 500 mg + Clavulanic Acid 125 mg" */
  composition?: string;
  batch?: string;
  expiry?: string;
  prescriptionOnly?: boolean;
  /** "tablet" | "capsule" draw a strip; "ml" a bottle label; "puff" an inhaler label. */
  unit: DoseUnit | null;
  /** Bottle size in ml, for syrups. */
  volumeMl?: number;
  /** ml per dose, shown on the measuring cup. */
  doseMl?: number;
}

const INKS = ["#1e3a8a", "#14532d", "#7c2d12", "#581c87", "#0f4c5c", "#831843"];

function inkFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return INKS[h % INKS.length];
}

/** Squeeze long text into `max` units of width instead of letting it overflow. */
function fit(text: string, fontSize: number, max: number, charWidth = 0.6) {
  const est = text.length * fontSize * charWidth;
  return est > max ? { textLength: max, lengthAdjust: "spacingAndGlyphs" as const } : {};
}

function RxMark({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g>
      <rect x={x} y={y} width="17" height="12" rx="2" fill="none" stroke={color} strokeWidth="1.2" />
      <text x={x + 8.5} y={y + 9.2} textAnchor="middle" fontSize="8.5" fontWeight="800" fill={color} fontFamily="Arial, sans-serif">
        Rx
      </text>
    </g>
  );
}

function StripBack({ info, uid }: { info: PackInfo; uid: string }) {
  const ink = inkFor(info.name);
  const lot = [info.batch && `B.No. ${info.batch}`, info.expiry && `EXP. ${info.expiry}`].filter(Boolean).join("   ");
  return (
    <svg viewBox="0 0 240 104" className="h-auto w-full" role="img" aria-label={`Illustrative drawing of the back of the ${info.name} strip`}>
      <defs>
        <linearGradient id={`foil${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f8fafc" />
          <stop offset="0.45" stopColor="#d5dae1" />
          <stop offset="0.55" stopColor="#eef1f5" />
          <stop offset="1" stopColor="#c3c9d2" />
        </linearGradient>
        <linearGradient id={`sheen${uid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`clip${uid}`}>
          <rect x="2" y="2" width="236" height="100" rx="7" />
        </clipPath>
        <filter id={`shadow${uid}`} x="-5%" y="-5%" width="110%" height="120%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#0f172a" floodOpacity="0.25" />
        </filter>
      </defs>
      <g filter={`url(#shadow${uid})`}>
        <rect x="2" y="2" width="236" height="100" rx="7" fill={`url(#foil${uid})`} stroke="#94a3b8" strokeWidth="0.8" />
      </g>
      <g clipPath={`url(#clip${uid})`}>
        {/* pockets pressed through from the front */}
        {[0, 1, 2, 3, 4].flatMap((c) =>
          [0, 1].map((r) => (
            <ellipse key={`${c}-${r}`} cx={26 + c * 47} cy={27 + r * 50} rx="17" ry="12" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.6" />
          )),
        )}
        {/* perforations between doses */}
        {[1, 2, 3, 4].map((c) => (
          <line key={c} x1={2 + c * 47} y1="2" x2={2 + c * 47} y2="102" stroke="#8b94a3" strokeWidth="0.8" strokeDasharray="2 2.5" />
        ))}
        <line x1="2" y1="52" x2="238" y2="52" stroke="#8b94a3" strokeWidth="0.8" strokeDasharray="2 2.5" />
        <rect x="-40" y="0" width="80" height="104" fill={`url(#sheen${uid})`} transform="rotate(18 120 52)" />

        {/* print: name, composition and lot on the top half; the same upside down on the bottom half, as on real strips */}
        <g fill={ink} fontFamily="Arial, Helvetica, sans-serif">
          <text x="10" y="19" fontSize="14" fontWeight="800" {...fit(info.name, 14, info.prescriptionOnly ? 192 : 218)}>
            {info.name}
          </text>
          {info.composition && (
            <text x="10" y="30" fontSize="6.8" {...fit(info.composition, 6.8, 220, 0.52)}>
              {info.composition}
            </text>
          )}
          {lot && (
            <text x="10" y="45" fontSize="7.5" fontFamily="'Courier New', monospace" fontWeight="700">
              {lot}
            </text>
          )}
          <g transform="rotate(180 120 52)" opacity="0.9">
            <text x="10" y="19" fontSize="14" fontWeight="800" {...fit(info.name, 14, 218)}>
              {info.name}
            </text>
            {info.composition && (
              <text x="10" y="30" fontSize="6.8" {...fit(info.composition, 6.8, 220, 0.52)}>
                {info.composition}
              </text>
            )}
          </g>
        </g>
        {info.prescriptionOnly && <RxMark x={214} y={8} color="#b91c1c" />}
      </g>
    </svg>
  );
}

function MeasuringCup({ x, y, doseMl }: { x: number; y: number; doseMl?: number }) {
  // Cup marked 0–15 ml; the dose level is filled and labelled.
  const top = y + 6;
  const bottom = y + 46;
  const level = doseMl ? Math.max(top, bottom - (Math.min(doseMl, 15) / 15) * (bottom - top)) : null;
  return (
    <g>
      <path d={`M${x} ${top} L${x + 30} ${top} L${x + 26} ${bottom} L${x + 4} ${bottom} Z`} fill="#f8fafc" stroke="#64748b" strokeWidth="1" />
      {level != null && (
        <path
          d={`M${x + 4 - ((level - bottom) / (bottom - top)) * 4} ${level} L${x + 26 + ((level - bottom) / (bottom - top)) * 4} ${level} L${x + 26} ${bottom} L${x + 4} ${bottom} Z`}
          fill="#c2671c"
          fillOpacity="0.75"
        />
      )}
      {[5, 10, 15].map((ml) => {
        const ly = bottom - (ml / 15) * (bottom - top);
        return (
          <g key={ml}>
            <line x1={x + 22} y1={ly} x2={x + 28} y2={ly} stroke="#475569" strokeWidth="0.8" />
            <text x={x + 33} y={ly + 2.5} fontSize="6" fill="#475569" fontFamily="Arial, sans-serif">
              {ml}
            </text>
          </g>
        );
      })}
      {doseMl != null && (
        <text x={x + 15} y={bottom + 12} textAnchor="middle" fontSize="10" fontWeight="800" fill="#7c2d12" fontFamily="Arial, sans-serif">
          {doseMl} ml
        </text>
      )}
    </g>
  );
}

function BottleLabel({ info, uid }: { info: PackInfo; uid: string }) {
  const ink = inkFor(info.name);
  const isSyrup = info.unit === "ml";
  const lot = [info.batch && `B.No. ${info.batch}`, info.expiry && `EXP. ${info.expiry}`].filter(Boolean).join("  ");
  return (
    <svg
      viewBox="0 0 240 104"
      className="h-auto w-full"
      role="img"
      aria-label={`Illustrative drawing of the ${info.name} label${isSyrup && info.doseMl ? `, with a measuring cup filled to ${info.doseMl} ml` : ""}`}
    >
      <defs>
        <filter id={`shadow${uid}`} x="-5%" y="-5%" width="110%" height="120%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#0f172a" floodOpacity="0.25" />
        </filter>
      </defs>
      <g filter={`url(#shadow${uid})`}>
        <rect x="2" y="2" width={isSyrup ? 186 : 236} height="100" rx="6" fill="#fffdf7" stroke="#cbd5e1" />
      </g>
      <rect x="2" y="2" width={isSyrup ? 186 : 236} height="14" rx="6" fill={ink} />
      <rect x="2" y="10" width={isSyrup ? 186 : 236} height="6" fill={ink} />
      <text x="10" y="12.5" fontSize="7.5" fontWeight="700" fill="#ffffff" fontFamily="Arial, sans-serif">
        {isSyrup ? `ORAL LIQUID${info.volumeMl ? ` · ${info.volumeMl} ml` : ""}` : "METERED-DOSE INHALER"}
      </text>
      <g fill={ink} fontFamily="Arial, Helvetica, sans-serif">
        <text x="10" y="36" fontSize="16" fontWeight="800" {...fit(info.name, 16, isSyrup ? 170 : 220)}>
          {info.name}
        </text>
        {info.composition && (
          <>
            <text x="10" y="50" fontSize="6.5" fill="#334155">
              {isSyrup ? "Each 5 ml contains:" : "Each puff delivers:"}
            </text>
            <text x="10" y="60" fontSize="7" fill="#334155" {...fit(info.composition, 7, isSyrup ? 172 : 222, 0.52)}>
              {info.composition}
            </text>
          </>
        )}
        <text x="10" y="76" fontSize="6.5" fill="#334155">
          {isSyrup ? "Shake well before use. Use the measuring cup." : "Shake well. Breathe out, then press and breathe in."}
        </text>
        {lot && (
          <text x="10" y="94" fontSize="7.5" fontFamily="'Courier New', monospace" fontWeight="700" fill="#0f172a">
            {lot}
          </text>
        )}
      </g>
      {info.prescriptionOnly && <RxMark x={isSyrup ? 165 : 213} y={84} color="#b91c1c" />}
      {isSyrup && <MeasuringCup x={198} y={22} doseMl={info.doseMl} />}
    </svg>
  );
}

export function PackVisual({ info }: { info: PackInfo }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  return info.unit === "ml" || info.unit === "puff" ? <BottleLabel info={info} uid={uid} /> : <StripBack info={info} uid={uid} />;
}
