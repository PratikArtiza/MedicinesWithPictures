"use client";

import type { ReactNode } from "react";
import type { DrugRecord } from "@/lib/types";

/**
 * Parametric drawing of a medicine: shape, colour, score line, capsule halves,
 * or a bottle / inhaler icon. Always ILLUSTRATIVE — the registry's visual
 * descriptors are unverified in this prototype (see the dashed outline).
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

export function PillVisual({ drug, size = 96 }: { drug: DrugRecord; size?: number }) {
  const h = Math.round((size * 2) / 3);
  const label = `Illustrative drawing of ${drug.brand}`;

  if (drug.form === "syrup") {
    return (
      <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
        <rect x="47" y="6" width="26" height="10" rx="2" fill="#475569" />
        <path d="M44 18h32v8c8 4 12 10 12 18v26a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6V44c0-8 4-14 12-18z" fill="#b45309" opacity="0.85" />
        <rect x="38" y="44" width="44" height="20" rx="3" fill="#fff7ed" />
        <text x="60" y="58" textAnchor="middle" fontSize="9" fill="#7c2d12" fontWeight="700">SYRUP</text>
      </svg>
    );
  }
  if (drug.form === "inhaler") {
    return (
      <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
        <rect x="52" y="4" width="22" height="46" rx="6" fill="#94a3b8" />
        <path d="M40 40h40v18a8 8 0 0 1-8 8H30a6 6 0 0 1-6-6v-6a14 14 0 0 1 14-14z" fill="#2563eb" />
        <rect x="18" y="54" width="14" height="12" rx="2" fill="#1e3a8a" />
      </svg>
    );
  }

  const v = drug.visual ?? { shape: "round", color: "#ffffff", scoreLine: false, illustrative: true as const };
  const fill = v.color;
  const stroke = shade(fill, -70);
  const highlight = shade(fill, 40);

  let body: ReactNode;
  let score: ReactNode = null;
  switch (v.shape) {
    case "round":
      body = <circle cx="60" cy="40" r="27" fill={fill} stroke={stroke} strokeWidth="2" />;
      if (v.scoreLine) score = <line x1="60" y1="16" x2="60" y2="64" stroke={stroke} strokeWidth="2" />;
      break;
    case "oval":
      body = <ellipse cx="60" cy="40" rx="42" ry="25" fill={fill} stroke={stroke} strokeWidth="2" />;
      if (v.scoreLine) score = <line x1="60" y1="17" x2="60" y2="63" stroke={stroke} strokeWidth="2" />;
      break;
    case "oblong":
      body = <rect x="14" y="19" width="92" height="42" rx="21" fill={fill} stroke={stroke} strokeWidth="2" />;
      if (v.scoreLine) score = <line x1="60" y1="21" x2="60" y2="59" stroke={stroke} strokeWidth="2" />;
      break;
    case "capsule": {
      const second = v.secondaryColor ?? shade(fill, 30);
      body = (
        <g>
          <path d="M60 20H34a20 20 0 0 0 0 40h26z" fill={fill} stroke={stroke} strokeWidth="2" />
          <path d="M60 20h26a20 20 0 0 1 0 40H60z" fill={second} stroke={shade(second, -70)} strokeWidth="2" />
        </g>
      );
      break;
    }
  }

  return (
    <svg width={size} height={h} viewBox="0 0 120 80" role="img" aria-label={label}>
      <rect x="2" y="2" width="116" height="76" rx="12" fill="none" stroke="#cbd5e1" strokeDasharray="4 4" />
      {body}
      {score}
      <ellipse cx="46" cy="30" rx="10" ry="4" fill={highlight} opacity="0.6" />
    </svg>
  );
}
