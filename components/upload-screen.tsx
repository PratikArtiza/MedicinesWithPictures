"use client";

import { ArrowRight, Camera, FileText, Lock, ReceiptIndianRupee, X } from "lucide-react";
import type { ReactNode } from "react";
import { sampleCases } from "@/lib/registry";
import { asset } from "@/lib/runtime";
import { Button, cx } from "./ui";

export interface ImageSource {
  url: string;
  name: string;
}

function UploadTile({
  step,
  title,
  hint,
  icon,
  value,
  onChange,
}: {
  step: string;
  title: string;
  hint: string;
  icon: ReactNode;
  value: ImageSource | null;
  onChange: (v: ImageSource | null) => void;
}) {
  return (
    <div className="relative">
      <label
        className={cx(
          "flex h-72 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-5 text-center transition",
          value ? "border-brand-600 bg-white" : "border-slate-300 bg-white hover:border-brand-600 hover:bg-brand-50",
        )}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value.url} alt={title} className="max-h-52 max-w-full rounded-lg object-contain shadow-md" />
        ) : (
          <>
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">{icon}</span>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700">{step}</span>
            <span className="text-lg font-bold text-slate-900">{title}</span>
            <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
              <Camera className="h-4 w-4" aria-hidden /> {hint}
            </span>
          </>
        )}
        {value && <span className="text-sm font-semibold text-slate-800">{title} ✓</span>}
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
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`Remove ${title}`}
          className="absolute right-3 top-3 rounded-full bg-white p-1.5 text-slate-600 shadow ring-1 ring-slate-200 hover:text-red-700"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function UploadScreen({
  rx,
  bill,
  onRx,
  onBill,
  onCreate,
  onSample,
}: {
  rx: ImageSource | null;
  bill: ImageSource | null;
  onRx: (v: ImageSource | null) => void;
  onBill: (v: ImageSource | null) => void;
  onCreate: () => void;
  onSample: (id: string) => void;
}) {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="py-6 text-center sm:py-10">
        <h1 className="text-3xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
          Prescription + bill → a simple medicine sheet
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-slate-600">
          Upload a photo of the doctor&apos;s prescription and the pharmacy bill. Get a printable sheet with a picture of each
          medicine, when to take it and what it is for — in English or 5 Indian languages.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <UploadTile step="Step 1" title="Prescription" hint="Take or choose a photo" icon={<FileText className="h-8 w-8" aria-hidden />} value={rx} onChange={onRx} />
        <UploadTile step="Step 2" title="Medicine bill" hint="Take or choose a photo" icon={<ReceiptIndianRupee className="h-8 w-8" aria-hidden />} value={bill} onChange={onBill} />
      </div>

      <div className="mt-6 flex flex-col items-center gap-2">
        <Button onClick={onCreate} disabled={!bill} className="px-8 py-3.5 text-base">
          Create medicine sheet <ArrowRight className="h-5 w-5" aria-hidden />
        </Button>
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {bill ? "Photos are read on this device." : "Add at least the bill to continue."} Nothing is stored.
        </p>
      </div>

      <div className="mt-10 border-t border-slate-200 pt-6">
        <p className="text-center text-sm font-semibold text-slate-700">No documents handy? Try a sample (fictional data):</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {sampleCases.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSample(c.id)}
              className="group flex items-center gap-3 rounded-xl bg-white p-2 text-left ring-1 ring-slate-200 transition hover:shadow-md hover:ring-brand-600"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset(c.images.rx)} alt="" className="h-16 w-14 shrink-0 rounded-md object-cover object-top" />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900">{c.title}</span>
                <span className="block truncate text-xs text-slate-500">{c.subtitle}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
