"use client";

import { Camera, Check, ChevronDown, Download, Eye, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { prepareImage } from "@/lib/client/image";
import { PATTERN_OPTIONS, patternString } from "@/lib/dosage";
import { buildPrescriptionBundle } from "@/lib/fhir";
import { itemLabel } from "@/lib/item-label";
import { redactText } from "@/lib/redaction";
import { localRegistry } from "@/lib/registry";
import type { DoseSchedule, FoodRelation, ReconciledItem, RxReadResult } from "@/lib/types";
import type { SheetMeta } from "./medicine-sheet";
import { Button, SEVERITY_STYLE, SeverityIcon, StatusChip, cx } from "./ui";

const FOOD_OPTIONS: { value: FoodRelation; label: string }[] = [
  { value: "any", label: "Any time" },
  { value: "before", label: "Before food" },
  { value: "after", label: "After food" },
  { value: "with", label: "With food" },
  { value: "empty", label: "Empty stomach" },
];

function applyPattern(s: DoseSchedule, value: string): DoseSchedule {
  if (value === "SOS") return { ...s, asNeeded: true, morning: 0, afternoon: 0, night: 0, maxPerDay: s.maxPerDay ?? 3 };
  const [m, a, n] = value.split("-").map(Number);
  return { ...s, asNeeded: false, morning: m, afternoon: a, night: n, bedtime: n > 0 ? s.bedtime : false };
}

function ItemCheck({
  item,
  onChange,
  onConfirm,
  onPhoto,
  onRemove,
  hasPhoto,
}: {
  item: ReconciledItem;
  onChange: (s: DoseSchedule) => void;
  onConfirm: (v: boolean) => void;
  onPhoto: (url: string) => void;
  onRemove: () => void;
  hasPhoto: boolean;
}) {
  const s = item.schedule;
  const unit = itemLabel(item).unit;
  const current = s.asNeeded ? "SOS" : patternString(s);
  const known = PATTERN_OPTIONS.includes(current as never) || current === "SOS";
  const concerns = item.flags.filter((f) => f.severity === "warning" || f.severity === "danger");
  const notes = item.flags.filter((f) => f.severity === "info" || (f.severity === "ok" && f.code === "GENERIC_EQUIVALENT"));

  return (
    <div className={cx("rounded-xl border-l-4 bg-white p-3 ring-1 ring-slate-200", SEVERITY_STYLE[item.status].border)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-bold text-slate-900">{itemLabel(item).name}</p>
          <p className="text-xs text-slate-500">
            {item.billedQty != null ? `Billed ${item.billedQty}` : "Not on bill"}
            {item.expectedQty != null ? ` · course needs ${item.expectedQty}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <StatusChip severity={item.status} />
          <button type="button" onClick={onRemove} aria-label="Remove medicine" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-[1.1fr_1.1fr_0.8fr] gap-2">
        <select
          aria-label="Dose"
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          value={known ? current : "custom"}
          onChange={(e) => onChange(applyPattern(s, e.target.value))}
        >
          {!known && <option value="custom">{current === "0-0-0" ? "Dose…" : current}</option>}
          {PATTERN_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
          <option value="SOS">SOS</option>
        </select>
        <select
          aria-label="Food"
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
          value={s.food}
          onChange={(e) => onChange({ ...s, food: e.target.value as FoodRelation })}
        >
          {FOOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Days"
          type="number"
          min={1}
          max={365}
          placeholder="Days"
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          value={s.durationDays ?? ""}
          onChange={(e) => onChange({ ...s, durationDays: e.target.value ? Number(e.target.value) : null })}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
        {(unit === "ml" || unit === "puff") && (
          <label className="flex items-center gap-1.5 font-semibold">
            {unit === "ml" ? "ml per dose" : "Puffs per dose"}
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              aria-label={unit === "ml" ? "ml per dose" : "Puffs per dose"}
              className={cx("w-16 rounded border px-1 py-0.5", s.amountPerIntake ? "border-slate-300" : "border-amber-500 bg-amber-50")}
              value={s.amountPerIntake ?? ""}
              onChange={(e) => onChange({ ...s, amountPerIntake: e.target.value ? Number(e.target.value) : undefined })}
            />
          </label>
        )}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" className="accent-brand-700" checked={s.bedtime} disabled={!s.night} onChange={(e) => onChange({ ...s, bedtime: e.target.checked })} />
          Night dose at bedtime
        </label>
        {s.asNeeded && (
          <label className="flex items-center gap-1.5">
            Max/day
            <input
              type="number"
              min={1}
              max={12}
              className="w-14 rounded border border-slate-300 px-1 py-0.5"
              value={s.maxPerDay ?? ""}
              onChange={(e) => onChange({ ...s, maxPerDay: e.target.value ? Number(e.target.value) : null })}
            />
          </label>
        )}
        <label className="ml-auto inline-flex cursor-pointer items-center gap-1 font-semibold text-brand-700">
          <Camera className="h-4 w-4" aria-hidden />
          {hasPhoto ? "Change photo" : "Photo of strip"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              // Downscale on the device and keep it as a data URL (small, printable, never uploaded).
              const url = URL.createObjectURL(f);
              try {
                onPhoto((await prepareImage(url, { maxSide: 900 })).dataUrl);
              } finally {
                URL.revokeObjectURL(url);
              }
            }}
          />
        </label>
      </div>

      {(concerns.length > 0 || notes.length > 0) && (
        <ul className="mt-2 space-y-1">
          {[...concerns, ...notes].map((f, i) => (
            <li key={i} className={cx("flex items-start gap-1.5 rounded-md px-2 py-1 text-xs ring-1", SEVERITY_STYLE[f.severity].chip)}>
              <SeverityIcon severity={f.severity} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{f.message}</span>
            </li>
          ))}
        </ul>
      )}
      {item.needsConfirmation && (
        <label
          className={cx(
            "mt-2 flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold",
            item.confirmed ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950",
          )}
        >
          <input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={item.confirmed} onChange={(e) => onConfirm(e.target.checked)} />
          {item.confirmed ? "Checked by pharmacist" : "I have checked this"}
        </label>
      )}
    </div>
  );
}

export function CheckPanel({
  items,
  read,
  rxImageUrl,
  billImageUrl,
  billText,
  meta,
  photos,
  onMeta,
  onEdit,
  onConfirm,
  onPhoto,
  onRemove,
  onAdd,
  onReparse,
}: {
  items: ReconciledItem[];
  read: RxReadResult | null;
  rxImageUrl: string | null;
  billImageUrl: string | null;
  billText: string;
  meta: SheetMeta;
  photos: Record<string, string>;
  onMeta: (m: SheetMeta) => void;
  onEdit: (key: string, s: DoseSchedule) => void;
  onConfirm: (key: string, v: boolean) => void;
  onPhoto: (key: string, url: string) => void;
  onRemove: (key: string) => void;
  onAdd: (drugId: string) => void;
  onReparse: (text: string) => void;
}) {
  // Without AI the pharmacist reads the doses off the prescription, so open it straight away.
  const [view, setView] = useState<"rx" | "bill" | null>(read?.provider === "manual" && rxImageUrl ? "rx" : null);
  const docs = [
    { id: "rx" as const, label: "Prescription", url: rxImageUrl },
    { id: "bill" as const, label: "Bill", url: billImageUrl },
  ].filter((d): d is { id: "rx" | "bill"; label: string; url: string } => Boolean(d.url));
  const shown = docs.find((d) => d.id === view);
  const [query, setQuery] = useState("");
  const [details, setDetails] = useState(false);
  const [redact, setRedact] = useState(true);
  const [draft, setDraft] = useState<string | null>(null);
  const drugs = localRegistry.all();
  const match = drugs.find((d) => d.brand.toLowerCase() === query.trim().toLowerCase());
  const pending = items.filter((i) => i.needsConfirmation && !i.confirmed).length;
  const fhir = useMemo(
    () => (details ? JSON.stringify(buildPrescriptionBundle({ items, advice: read?.advice ?? null }), null, 2) : ""),
    [details, items, read],
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Pharmacist check</h2>
          {items.length === 0 ? null : pending > 0 ? (
            <StatusChip severity="warning">{pending} to check</StatusChip>
          ) : (
            <StatusChip severity="ok">All checked</StatusChip>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {read?.provider === "manual"
            ? "No AI connected: set each dose from the prescription shown below."
            : read?.provider === "mock"
              ? "Sample case: the prescription read is pre-computed for this demo."
              : `Prescription read by self-hosted AI${read?.model ? ` (${read.model})` : ""}. Check anything highlighted.`}
        </p>
        {docs.length > 0 && (
          <div className="mt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Documents · tap to enlarge</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {docs.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setView((v) => (v === d.id ? null : d.id))}
                  aria-pressed={view === d.id}
                  className={cx(
                    "overflow-hidden rounded-lg bg-slate-50 text-left transition hover:ring-brand-600",
                    view === d.id ? "ring-2 ring-brand-600" : "ring-1 ring-slate-200",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.url} alt="" className="h-28 w-full object-cover object-top" />
                  <span className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-800">
                    <Eye className="h-3.5 w-3.5" aria-hidden /> {d.label}
                  </span>
                </button>
              ))}
            </div>
            {shown && (
              <figure className="mt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={shown.url} alt={shown.label} className="max-h-[560px] w-full rounded-lg bg-slate-50 object-contain ring-1 ring-slate-200" />
                <figcaption className="mt-1 flex justify-between text-xs">
                  <a href={shown.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 hover:underline">
                    Open full size
                  </a>
                  <button type="button" onClick={() => setView(null)} className="font-semibold text-slate-600 hover:underline">
                    Close
                  </button>
                </figcaption>
              </figure>
            )}
          </div>
        )}
      </div>

      {items.length === 0 && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
          No medicines could be read from the bill photo. Add them by name below, or open “Technical details” to type or
          paste the bill lines.
        </div>
      )}

      {items.map((item) => (
        <ItemCheck
          key={item.key}
          item={item}
          hasPhoto={Boolean(photos[item.key])}
          onChange={(s) => onEdit(item.key, s)}
          onConfirm={(v) => onConfirm(item.key, v)}
          onPhoto={(url) => onPhoto(item.key, url)}
          onRemove={() => onRemove(item.key)}
        />
      ))}

      <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
        <label className="text-xs font-semibold text-slate-700" htmlFor="add-med">
          Add a medicine (if the bill missed one)
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="add-med"
            list="drug-names"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Start typing a brand…"
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
          <datalist id="drug-names">
            {drugs.map((d) => (
              <option key={d.id} value={d.brand} />
            ))}
          </datalist>
          <Button
            variant="secondary"
            className="px-3 py-1.5"
            disabled={!match}
            onClick={() => {
              if (match) {
                onAdd(match.id);
                setQuery("");
              }
            }}
          >
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200">
        <label className="text-xs font-semibold text-slate-700">
          Patient name (optional)
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-normal"
            value={meta.patientName}
            onChange={(e) => onMeta({ ...meta, patientName: e.target.value })}
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Pharmacy name (optional)
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-normal"
            value={meta.pharmacyName}
            onChange={(e) => onMeta({ ...meta, pharmacyName: e.target.value })}
          />
        </label>
        <p className="col-span-2 text-[11px] text-slate-500">Typed details stay on this device and appear only on the printed sheet.</p>
      </div>

      <div className="rounded-xl bg-white ring-1 ring-slate-200">
        <button
          type="button"
          onClick={() => setDetails((d) => !d)}
          className="flex w-full items-center justify-between px-3 py-2 text-sm font-semibold text-slate-700"
          aria-expanded={details}
        >
          Technical details (bill text, privacy, ABDM record)
          <ChevronDown className={cx("h-4 w-4 transition-transform", details && "rotate-180")} aria-hidden />
        </button>
        {details && (
          <div className="space-y-3 border-t border-slate-200 p-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input type="checkbox" className="accent-brand-700" checked={redact} onChange={(e) => setRedact(e.target.checked)} />
              DPDP privacy redaction (what an AI server would see)
            </label>
            {draft === null ? (
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-800">
                {billText ? (redact ? redactText(billText).redacted : billText) : "No bill text."}
              </pre>
            ) : (
              <textarea
                aria-label="Bill text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="1 DOLO 650 TAB DL1234 03/28 15 2.06 30.90"
                className="h-48 w-full rounded-lg border border-slate-300 p-2 font-mono text-[11px]"
              />
            )}
            <div className="flex gap-2">
              {draft === null ? (
                <Button variant="secondary" className="flex-1 py-1.5 text-xs" onClick={() => setDraft(billText)}>
                  Edit bill text
                </Button>
              ) : (
                <>
                  <Button
                    className="flex-1 py-1.5 text-xs"
                    onClick={() => {
                      onReparse(draft);
                      setDraft(null);
                    }}
                  >
                    Re-read medicines from this text
                  </Button>
                  <Button variant="ghost" className="py-1.5 text-xs" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                </>
              )}
            </div>
            <Button
              variant="secondary"
              className="w-full py-1.5 text-xs"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(new Blob([fhir], { type: "application/fhir+json" }));
                a.download = "prescription-record.fhir.json";
                a.click();
              }}
            >
              <Download className="h-4 w-4" aria-hidden /> Download ABDM-style FHIR record (JSON)
            </Button>
            {read?.warnings.map((w) => (
              <p key={w} className="text-[11px] text-slate-500">
                {w}
              </p>
            ))}
          </div>
        )}
      </div>
      {pending === 0 && items.length > 0 && (
        <p className="flex items-center gap-1 text-xs font-semibold text-emerald-800">
          <Check className="h-4 w-4" aria-hidden /> Ready to download or print.
        </p>
      )}
    </div>
  );
}
