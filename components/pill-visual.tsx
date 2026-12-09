"use client";

import { useId, type ReactNode } from "react";
import type { DrugRecord } from "@/lib/types";

/**
 * Rendered drawing of a medicine: tablet shape and colour with soft 3-D
 * shading, score groove, two-tone capsule, amber syrup bottle or inhaler.
 * Always ILLUSTRATIVE — registry appearance data is unverified, so the sheet
 * labels it and lets the pharmacist attach a real photo of the strip instead.
 */

function shade(hex: string, amount: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

export function PillVisual({ drug, size = 120 }: { drug: DrugRecord; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const h = Math.round((size * 2) / 3);
  const label = `Illustrative drawing of ${drug.brand}`;
  const shadow = (
    <filter id={`sh${uid}`} x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#0f172a" floodOpacity="0.28" />
    </filter>
  );

  if (drug.form === "syrup") {
    return (
      <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
        <defs>
          {shadow}
          <linearGradient id={`gl${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor="#7c3a0b" />
            <stop offset="0.35" stopColor="#c2671c" />
            <stop offset="1" stopColor="#6b2f08" />
          </linearGradient>
        </defs>
        <g filter={`url(#sh${uid})`}>
          <rect x="49" y="4" width="22" height="11" rx="2" fill="#e2e8f0" stroke="#94a3b8" />
          <path d="M46 16h28v7c9 4 13 11 13 20v27a6 6 0 0 1-6 6H39a6 6 0 0 1-6-6V43c0-9 4-16 13-20z" fill={`url(#gl${uid})`} />
          <rect x="38" y="42" width="44" height="22" rx="3" fill="#fffbeb" />
          <rect x="42" y="47" width="36" height="3" rx="1" fill="#f59e0b" />
          <rect x="42" y="53" width="28" height="2.5" rx="1" fill="#cbd5e1" />
          <rect x="42" y="58" width="22" height="2.5" rx="1" fill="#cbd5e1" />
        </g>
      </svg>
    );
  }
  if (drug.form === "inhaler") {
    return (
      <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
        <defs>
          {shadow}
          <linearGradient id={`in${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor="#1e40af" />
            <stop offset="0.4" stopColor="#3b82f6" />
            <stop offset="1" stopColor="#1e3a8a" />
          </linearGradient>
          <linearGradient id={`ca${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor="#94a3b8" />
            <stop offset="0.5" stopColor="#f1f5f9" />
            <stop offset="1" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <g filter={`url(#sh${uid})`}>
          <rect x="54" y="2" width="20" height="44" rx="5" fill={`url(#ca${uid})`} />
          <path d="M44 36h36v22a8 8 0 0 1-8 8H32a6 6 0 0 1-6-6v-6a18 18 0 0 1 18-18z" fill={`url(#in${uid})`} />
          <rect x="20" y="54" width="14" height="12" rx="2" fill="#172554" />
        </g>
      </svg>
    );
  }

  const v = drug.visual ?? { shape: "round", color: "#ffffff", scoreLine: false, illustrative: true as const };
  const base = v.color;
  const edge = shade(base, -60);
  const second = v.secondaryColor ?? shade(base, 35);

  const grad = (id: string, color: string) => (
    <radialGradient id={id} cx="0.35" cy="0.3" r="0.85">
      <stop offset="0" stopColor={shade(color, 28)} />
      <stop offset="0.55" stopColor={color} />
      <stop offset="1" stopColor={shade(color, -38)} />
    </radialGradient>
  );
  const grooveLine = (x: number, y1: number, y2: number) => (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke={shade(base, -55)} strokeWidth="1.6" strokeLinecap="round" />
      <line x1={x + 1.4} y1={y1} x2={x + 1.4} y2={y2} stroke={shade(base, 30)} strokeWidth="1" strokeLinecap="round" />
    </g>
  );

  let body: ReactNode;
  let groove: ReactNode = null;
  switch (v.shape) {
    case "round":
      body = <circle cx="60" cy="40" r="28" fill={`url(#b${uid})`} stroke={edge} strokeWidth="1" />;
      if (v.scoreLine) groove = grooveLine(59.3, 16, 64);
      break;
    case "oval":
      body = <ellipse cx="60" cy="40" rx="44" ry="26" fill={`url(#b${uid})`} stroke={edge} strokeWidth="1" />;
      if (v.scoreLine) groove = grooveLine(59.3, 17, 63);
      break;
    case "oblong":
      body = <rect x="12" y="18" width="96" height="44" rx="22" fill={`url(#b${uid})`} stroke={edge} strokeWidth="1" />;
      if (v.scoreLine) groove = grooveLine(59.3, 20, 60);
      break;
    case "capsule":
      body = (
        <g>
          <path d="M60 19H35a21 21 0 0 0 0 42h25z" fill={`url(#b${uid})`} stroke={edge} strokeWidth="1" />
          <path d="M60 19h25a21 21 0 0 1 0 42H60z" fill={`url(#c${uid})`} stroke={shade(second, -60)} strokeWidth="1" />
          <line x1="60" y1="19" x2="60" y2="61" stroke={shade(base, -45)} strokeWidth="1.2" />
        </g>
      );
      break;
  }

  return (
    <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
      <defs>
        {shadow}
        {grad(`b${uid}`, base)}
        {grad(`c${uid}`, second)}
      </defs>
      <g filter={`url(#sh${uid})`}>{body}</g>
      {groove}
      <ellipse cx="44" cy="29" rx="12" ry="4.5" fill="#ffffff" opacity="0.45" />
    </svg>
  );
}
