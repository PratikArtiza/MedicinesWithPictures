"use client";

import type { ReactNode } from "react";
import { ChevronRight, FileText, ImagePlus, Receipt, Sparkles } from "lucide-react";
import { sampleCases } from "@/lib/registry";
import { asset } from "@/lib/runtime";
import { Button, Card, Pill, cx } from "./ui";

export interface ImageSource {
  url: string;
  name: string;
}

function UploadBox({
  label,
  hint,
  icon,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  icon: ReactNode;
  value: ImageSource | null;
  onChange: (v: ImageSource | null) => void;
}) {
  return (
    <label
      className={cx(
        "flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition-colors",
        value ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-white hover:border-brand-600 hover:bg-brand-50",
      )}
    >
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={value.url} alt={label} className="max-h-40 rounded-lg object-contain shadow" />
      ) : (
        <span className="text-brand-700">{icon}</span>
      )}
      <span className="font-semibold text-slate-900">{label}</span>
      <span className="text-xs text-slate-600">{value ? value.name : hint}</span>
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          onChange(f ? { url: URL.createObjectURL(f), name: f.name } : null);
        }}
      />
    </label>
  );
}

export function StepCapture({
  bill,
  rx,
  onBill,
  onRx,
  onSample,
  onContinue,
}: {
  bill: ImageSource | null;
  rx: ImageSource | null;
  onBill: (v: ImageSource | null) => void;
  onRx: (v: ImageSource | null) => void;
  onSample: (id: string) => void;
  onContinue: () => void;
}) {
  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-brand-700" aria-hidden />
          <h2 className="text-lg font-bold text-slate-900">Try a sample case — works instantly, no AI or internet needed</h2>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Synthetic bills and prescriptions (fictional pharmacy, doctor and patient) with real Indian brand names.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {sampleCases.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSample(c.id)}
              className="group flex flex-col overflow-hidden rounded-xl bg-white text-left ring-1 ring-slate-200 transition hover:shadow-md hover:ring-brand-600"
            >
              <div className="grid h-36 grid-cols-2 gap-px bg-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset(c.images.bill)} alt="" className="h-36 w-full bg-white object-cover object-top" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset(c.images.rx)} alt="" className="h-36 w-full bg-white object-cover object-top" />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <span className="text-xs font-bold uppercase tracking-wide text-brand-700">Case {i + 1}</span>
                <span className="font-bold text-slate-900">{c.title}</span>
                <span className="text-sm text-slate-600">{c.subtitle}</span>
                <span className="mt-auto flex flex-wrap gap-1 pt-1">
                  {c.tags.map((t) => (
                    <Pill key={t}>{t}</Pill>
                  ))}
                </span>
                <span className="inline-flex items-center gap-1 pt-2 text-sm font-semibold text-brand-700 group-hover:underline">
                  Run this case <ChevronRight className="h-4 w-4" aria-hidden />
                </span>
              </div>
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Or use your own documents</h2>
        <p className="mt-1 text-sm text-slate-600">
          Photos stay in your browser. The bill is read on this device; the prescription is sent only to the AI server
          you configure (self-hosted by default). Without AI you simply confirm the doses yourself.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <UploadBox
            label="A · Printed pharmacy (GST) bill"
            hint="Tap to take a photo or choose a file"
            icon={<Receipt className="h-10 w-10" aria-hidden />}
            value={bill}
            onChange={onBill}
          />
          <UploadBox
            label="B · Doctor's prescription (parchi)"
            hint="Handwritten or printed"
            icon={<FileText className="h-10 w-10" aria-hidden />}
            value={rx}
            onChange={onRx}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            <ImagePlus className="mr-1 inline h-4 w-4" aria-hidden />
            Tip: flat paper, good light, the whole bill in the frame.
          </p>
          <Button onClick={onContinue} disabled={!bill}>
            Continue <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </Card>
    </div>
  );
}
