"use client";

import { Bot, Check, ChevronLeft, ChevronRight, Cpu, Hand, ShieldCheck } from "lucide-react";
import { patternString, PATTERN_OPTIONS } from "@/lib/dosage";
import { compositionLabel, localRegistry } from "@/lib/registry";
import type { DoseSchedule, FoodRelation, ReconciledItem, RxReadResult } from "@/lib/types";
import { PillVisual } from "./pill-visual";
import type { ImageSource } from "./step-capture";
import { Button, Card, Pill, SEVERITY_STYLE, SeverityIcon, StatusChip, cx } from "./ui";

const FOOD_OPTIONS: { value: FoodRelation; label: string }[] = [
  { value: "any", label: "No food rule" },
  { value: "before", label: "Before food (AC)" },
  { value: "after", label: "After food (PC)" },
  { value: "with", label: "With food" },
  { value: "empty", label: "Empty stomach" },
];

function applyPattern(s: DoseSchedule, value: string): DoseSchedule {
  if (value === "SOS") return { ...s, asNeeded: true, morning: 0, afternoon: 0, night: 0, maxPerDay: s.maxPerDay ?? 3 };
  const [m, a, n] = value.split("-").map(Number);
  return { ...s, asNeeded: false, morning: m, afternoon: a, night: n, bedtime: n > 0 ? s.bedtime : false };
}

function ItemEditor({
  item,
  onChange,
  onConfirm,
}: {
  item: ReconciledItem;
  onChange: (s: DoseSchedule) => void;
  onConfirm: () => void;
}) {
  const drug = localRegistry.get(item.drugId);
  const prescribed = localRegistry.get(item.prescribed?.drugId);
  const s = item.schedule;
  const current = s.asNeeded ? "SOS" : patternString(s);
  const style = SEVERITY_STYLE[item.status];

  return (
    <Card className={cx("border-l-4 p-4", style.border)}>
      <div className="flex flex-wrap items-start gap-4">
        {drug && <PillVisual drug={drug} size={84} />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">{drug?.brand ?? item.dispensed?.raw ?? item.prescribed?.brandRead}</h3>
            <StatusChip severity={item.status} />
            {item.needsConfirmation && item.confirmed && <Pill className="bg-emerald-100 text-emerald-900">Confirmed</Pill>}
          </div>
          {drug && <p className="text-sm text-slate-600">{compositionLabel(drug)}</p>}
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            {item.prescribed && (
              <span>
                <b>Prescription read:</b> “{item.prescribed.brandRead}”
                {prescribed && prescribed.id !== drug?.id ? ` → ${prescribed.brand}` : ""}
              </span>
            )}
            {item.dispensed && (
              <span>
                <b>Bill:</b> <span className="font-mono">{item.dispensed.raw.slice(0, 60)}</span>
              </span>
            )}
          </div>
        </div>
        <div className="text-right text-sm">
          <div className="text-slate-500">Billed / needed</div>
          <div className="text-xl font-bold text-slate-900">
            {item.billedQty ?? "—"} / {item.expectedQty ?? "—"}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <label className="text-xs font-semibold text-slate-700">
          Dose (morning-afternoon-night)
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            value={PATTERN_OPTIONS.includes(current as never) || current === "SOS" ? current : "custom"}
            onChange={(e) => onChange(applyPattern(s, e.target.value))}
          >
            {!PATTERN_OPTIONS.includes(current as never) && current !== "SOS" && (
              <option value="custom">{current === "0-0-0" ? "— choose —" : current}</option>
            )}
            {PATTERN_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
            <option value="SOS">SOS (only when needed)</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Food
          <select
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            value={s.food}
            onChange={(e) => onChange({ ...s, food: e.target.value as FoodRelation })}
          >
            {FOOD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Days {s.asNeeded && "(optional)"}
          <input
            type="number"
            min={1}
            max={365}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            value={s.durationDays ?? ""}
            placeholder="until reviewed"
            onChange={(e) => onChange({ ...s, durationDays: e.target.value ? Number(e.target.value) : null })}
          />
        </label>
        <div className="flex flex-col justify-end gap-1 text-xs font-semibold text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-700"
              checked={s.bedtime}
              disabled={!s.night}
              onChange={(e) => onChange({ ...s, bedtime: e.target.checked })}
            />
            Night dose at bedtime (HS)
          </label>
          {s.asNeeded && (
            <label className="flex items-center gap-2">
              Max/day
              <input
                type="number"
                min={1}
                max={12}
                className="w-16 rounded border border-slate-300 px-1 py-1"
                value={s.maxPerDay ?? ""}
                onChange={(e) => onChange({ ...s, maxPerDay: e.target.value ? Number(e.target.value) : null })}
              />
            </label>
          )}
        </div>
      </div>

      <ul className="mt-4 space-y-1.5">
        {item.flags.map((f, i) => (
          <li key={i} className={cx("flex items-start gap-2 rounded-lg px-3 py-2 text-sm ring-1", SEVERITY_STYLE[f.severity].chip)}>
            <SeverityIcon severity={f.severity} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{f.message}</span>
          </li>
        ))}
      </ul>

      {item.needsConfirmation && !item.confirmed && (
        <div className="mt-3 flex justify-end">
          <Button onClick={onConfirm} variant={item.status === "danger" ? "danger" : "primary"}>
            <Check className="h-4 w-4" aria-hidden /> I have checked this with the bill / pharmacist
          </Button>
        </div>
      )}
    </Card>
  );
}

export function StepConfirm({
  rx,
  rxImage,
  rxPreview,
  maskHeader,
  onMaskHeader,
  read,
  items,
  onEdit,
  onConfirm,
  onConfirmAll,
  onBack,
  onNext,
  onRetry,
}: {
  rx: ImageSource | null;
  rxImage: ImageSource | null;
  rxPreview: string | null;
  maskHeader: boolean;
  onMaskHeader: (v: boolean) => void;
  read: RxReadResult | null;
  items: ReconciledItem[];
  onEdit: (key: string, s: DoseSchedule) => void;
  onConfirm: (key: string) => void;
  onConfirmAll: () => void;
  onBack: () => void;
  onNext: () => void;
  onRetry: () => void;
}) {
  const pending = items.filter((i) => i.needsConfirmation && !i.confirmed);
  const counts = {
    danger: items.filter((i) => i.status === "danger").length,
    warning: items.filter((i) => i.status === "warning").length,
    ok: items.filter((i) => i.status === "ok" || i.status === "info").length,
  };
  const provider = read?.provider;
  const ProviderIcon = provider === "manual" ? Hand : provider === "mock" ? Cpu : Bot;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">Prescription</span>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={maskHeader} onChange={(e) => onMaskHeader(e.target.checked)} />
                Mask header before AI
              </label>
            </div>
            {rxPreview || rx ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={rxPreview ?? rx!.url} alt="Prescription" className="max-h-[520px] w-full bg-slate-50 object-contain" />
            ) : (
              <p className="p-6 text-sm text-slate-500">No prescription image — the bill drives the list and you enter doses.</p>
            )}
            {rxImage && maskHeader && (
              <p className="border-t border-slate-200 px-4 py-2 text-xs text-slate-600">
                The top band (letterhead, patient line) is blacked out on this device before the image is sent to an AI
                server. Re-run the read to apply.
              </p>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <ProviderIcon className="h-5 w-5 text-brand-700" aria-hidden />
              {provider === "mock" && "Demo reader (pre-computed)"}
              {provider === "manual" && "No AI — manual confirmation"}
              {provider === "ollama" && "Self-hosted AI (Ollama)"}
              {provider === "openai-compatible" && "Self-hosted AI (OpenAI-compatible)"}
            </div>
            {read?.model && <p className="mt-1 text-xs text-slate-600">Model: {read.model}</p>}
            {read?.warnings.map((w) => (
              <p key={w} className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 ring-1 ring-amber-200">
                {w}
              </p>
            ))}
            {read?.advice && (
              <p className="mt-2 text-sm text-slate-700">
                <b>Doctor&apos;s advice:</b> {read.advice}
              </p>
            )}
            <Button variant="ghost" className="mt-2 px-2 py-1 text-xs" onClick={onRetry}>
              Re-run prescription read
            </Button>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden />
              <span className="font-semibold text-slate-900">Cross-check result</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {counts.danger > 0 && <StatusChip severity="danger">{counts.danger} alert</StatusChip>}
              {counts.warning > 0 && <StatusChip severity="warning">{counts.warning} to check</StatusChip>}
              <StatusChip severity="ok">{counts.ok} fine</StatusChip>
            </div>
          </Card>
          {items.map((item) => (
            <ItemEditor key={item.key} item={item} onChange={(s) => onEdit(item.key, s)} onConfirm={() => onConfirm(item.key)} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          {pending.length > 0 && (
            <>
              <span className="text-sm text-slate-700">{pending.length} item(s) need your confirmation</span>
              <Button variant="ghost" onClick={onConfirmAll} className="text-xs">
                Confirm all (demo)
              </Button>
            </>
          )}
          <Button onClick={onNext} disabled={pending.length > 0 || items.length === 0}>
            Generate medicine guide <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
