"use client";

import { ChevronLeft, ChevronRight, Eye, EyeOff, LoaderCircle, Lock, ScanLine } from "lucide-react";
import { useMemo, useState } from "react";
import { MATCH_CONFIDENT } from "@/lib/fuzzy";
import { redactText } from "@/lib/redaction";
import { compositionLabel, localRegistry } from "@/lib/registry";
import type { BillLine } from "@/lib/types";
import type { ImageSource } from "./step-capture";
import { Button, Card, Pill, StatusChip, cx } from "./ui";

export type OcrSource = "precomputed" | "live" | "typed";

export function StepBill({
  bill,
  text,
  source,
  lines,
  ocrProgress,
  redact,
  onRedact,
  onText,
  onLiveOcr,
  onBack,
  onNext,
  busy,
}: {
  bill: ImageSource | null;
  text: string;
  source: OcrSource | null;
  lines: BillLine[];
  ocrProgress: { p: number; status: string } | null;
  redact: boolean;
  onRedact: (v: boolean) => void;
  onText: (v: string) => void;
  onLiveOcr: () => void;
  onBack: () => void;
  onNext: () => void;
  busy: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const red = useMemo(() => redactText(text), [text]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">Pharmacy bill</div>
          {bill ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bill.url} alt="Pharmacy bill" className="max-h-[560px] w-full bg-slate-50 object-contain" />
          ) : (
            <p className="p-6 text-sm text-slate-500">No bill image.</p>
          )}
        </Card>

        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <ScanLine className="h-4 w-4" aria-hidden /> Text read from the bill
              {source === "precomputed" && <Pill className="bg-amber-100 text-amber-900">Pre-computed demo OCR</Pill>}
              {source === "live" && <Pill className="bg-emerald-100 text-emerald-900">Live OCR in your browser</Pill>}
              {source === "typed" && <Pill>Typed / edited</Pill>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={onLiveOcr} disabled={!bill || Boolean(ocrProgress)} className="py-1.5">
                {ocrProgress ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <ScanLine className="h-4 w-4" aria-hidden />}
                {ocrProgress ? `${Math.round(ocrProgress.p * 100)}% ${ocrProgress.status}` : "Run live OCR (Tesseract.js)"}
              </Button>
              <Button variant="ghost" onClick={() => setEditing((e) => !e)} className="py-1.5">
                {editing ? "Done editing" : "Edit text"}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={redact} onChange={(e) => onRedact(e.target.checked)} />
              <Lock className="h-4 w-4" aria-hidden /> DPDP privacy redaction
            </label>
            <span className="text-xs text-slate-600">
              {redact ? (
                <>
                  <EyeOff className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                  {red.findings.length} identifiers masked before any AI step
                </>
              ) : (
                <>
                  <Eye className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                  Showing original text (stays on this device)
                </>
              )}
            </span>
          </div>

          {editing ? (
            <textarea
              value={text}
              onChange={(e) => onText(e.target.value)}
              className="min-h-72 flex-1 resize-y p-4 font-mono text-xs text-slate-900 outline-none"
              aria-label="Bill text"
              placeholder="Run live OCR, or paste / type the bill lines here (e.g. 1 DOLO 650 TAB DL1234 03/28 15 2.06 30.90)"
            />
          ) : (
            <pre className="min-h-72 flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-slate-900">
              {text ? (redact ? <Highlighted text={red.redacted} /> : text) : (
                <span className="text-slate-500">
                  No text yet. Click “Run live OCR” to read the bill in your browser, or “Edit text” to type it.
                </span>
              )}
            </pre>
          )}
          {redact && red.findings.length > 0 && (
            <div className="flex flex-wrap gap-1 border-t border-slate-200 px-4 py-2">
              {Array.from(new Set(red.findings.map((f) => f.type))).map((t) => (
                <Pill key={t} className="bg-slate-800 text-white">{t.replace("_", " ")}</Pill>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="font-bold text-slate-900">Medicines matched to the drug registry</h3>
          <p className="text-xs text-slate-600">
            Fuzzy matching corrects thermal-print OCR noise (e.g. “AUGMNTN”, “D0LO”). Jan Aushadhi drug codes are matched exactly.
          </p>
        </div>
        {lines.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">No medicine lines found yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Bill text</th>
                  <th className="px-4 py-2">Matched medicine</th>
                  <th className="px-4 py-2">Qty</th>
                  <th className="px-4 py-2">Batch / Exp</th>
                  <th className="px-4 py-2">Match</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => {
                  const d = localRegistry.get(l.drugId);
                  const la = localRegistry.get(l.lookAlikeId);
                  return (
                    <tr key={l.index} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-2 font-mono text-xs text-slate-700">{l.raw}</td>
                      <td className="px-4 py-2">
                        {d ? (
                          <>
                            <div className="font-semibold text-slate-900">{d.brand}</div>
                            <div className="text-xs text-slate-600">{compositionLabel(d)}</div>
                            {la && <div className="text-xs font-semibold text-amber-800">Look-alike: {la.brand}</div>}
                          </>
                        ) : (
                          <span className="text-red-700">Not recognised</span>
                        )}
                      </td>
                      <td className="px-4 py-2 font-semibold">{l.qty ?? "—"}</td>
                      <td className="px-4 py-2 text-xs text-slate-600">
                        {l.batch ?? "—"} · {l.expiry ?? "—"}
                      </td>
                      <td className="px-4 py-2">
                        <StatusChip severity={!d ? "danger" : la || l.matchScore < MATCH_CONFIDENT ? "warning" : "ok"}>
                          {Math.round(l.matchScore * 100)}%
                        </StatusChip>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="flex justify-between">
        <Button variant="secondary" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
        <Button onClick={onNext} disabled={lines.length === 0 || busy}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : null}
          Read prescription &amp; cross-check <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function Highlighted({ text }: { text: string }) {
  const parts = text.split(/(\[[A-Z ]+\]|•+\d{2})/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\[[A-Z ]+\]$|^•+\d{2}$/.test(p) ? (
          <mark key={i} className={cx("rounded bg-slate-900 px-1 text-white")}>
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
