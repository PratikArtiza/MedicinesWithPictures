"use client";

import { ArrowRight, Camera, FileText, LoaderCircle, Lock, ReceiptIndianRupee, Sparkles, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { documentError, loadDocument, type ImageSource } from "@/lib/client/document";
import { sampleCases } from "@/lib/registry";
import { asset } from "@/lib/runtime";
import { Button, cx } from "./ui";

export type { ImageSource };

function UploadTile({
  step,
  title,
  why,
  icon,
  value,
  onChange,
}: {
  step: string;
  title: string;
  /** Why this document is needed, shown on the empty tile. */
  why: string;
  icon: ReactNode;
  value: ImageSource | null;
  onChange: (v: ImageSource | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      onChange(await loadDocument(file));
    } catch (e) {
      onChange(null);
      setError(documentError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <label
        className={cx(
          "flex h-72 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-5 text-center transition",
          value ? "border-brand-600 bg-white" : "border-slate-300 bg-white hover:border-brand-600 hover:bg-brand-50",
          error && "border-red-400",
        )}
      >
        {busy ? (
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-700" aria-hidden /> Opening the file on this device…
          </span>
        ) : value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value.url} alt={title} className="max-h-52 max-w-full rounded-lg object-contain object-top shadow-md" />
        ) : (
          <>
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">{icon}</span>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700">{step}</span>
            <span className="text-lg font-bold text-slate-900">{title}</span>
            <span className="max-w-xs text-xs text-slate-500">{why}</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
              <Camera className="h-4 w-4" aria-hidden /> Take a photo, or choose a photo or PDF
            </span>
          </>
        )}
        {value && !busy && (
          <span className="text-sm font-semibold text-slate-800">
            {title} ✓
            {value.kind === "pdf" && value.pages && (
              <span className="ml-1 font-normal text-slate-500">
                · PDF
                {value.pages.total > value.pages.used
                  ? `, first ${value.pages.used} of ${value.pages.total} pages`
                  : value.pages.total > 1
                    ? `, ${value.pages.total} pages`
                    : ""}
              </span>
            )}
          </span>
        )}
        {error && (
          <span role="alert" className="text-sm font-semibold text-red-700">
            {error}
          </span>
        )}
        <input
          type="file"
          accept="image/*,application/pdf,.pdf"
          className="sr-only"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {value && !busy && (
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
  sampleId,
}: {
  rx: ImageSource | null;
  bill: ImageSource | null;
  onRx: (v: ImageSource | null) => void;
  onBill: (v: ImageSource | null) => void;
  onCreate: () => void;
  onSample: (id: string) => void;
  /** The sample case currently loaded into the two boxes, if any. */
  sampleId: string | null;
}) {
  const tilesRef = useRef<HTMLDivElement>(null);
  const sample = sampleCases.find((c) => c.id === sampleId);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="py-6 text-center sm:py-10">
        <h1 className="text-3xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
          Prescription + bill → a simple medicine sheet
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-slate-600">
          Add the doctor&apos;s prescription and the pharmacy bill, as a photo or a PDF. Get a printable sheet with a picture of
          each medicine, when to take it and what it is for — in English or 5 Indian languages.
        </p>
      </div>

      <div ref={tilesRef} className="scroll-mt-4">
        {sample && (
          <p className="mb-3 flex items-center justify-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-center text-sm text-brand-900 ring-1 ring-brand-200">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              Sample loaded: <b>{sample.title}</b> (fictional documents). Press <b>Create medicine sheet</b>.
            </span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <UploadTile
          step="Step 1"
          title="Prescription"
          why="The doctor's instructions: how much, when and for how many days."
          icon={<FileText className="h-8 w-8" aria-hidden />}
          value={rx}
          onChange={onRx}
        />
        <UploadTile
          step="Step 2"
          title="Medicine bill"
          why="What the pharmacy actually gave: exact brand, strength and quantity."
          icon={<ReceiptIndianRupee className="h-8 w-8" aria-hidden />}
          value={bill}
          onChange={onBill}
        />
      </div>

      <div className="mt-6 flex flex-col items-center gap-2">
        <Button onClick={onCreate} disabled={!bill || !rx} className="px-8 py-3.5 text-base">
          Create medicine sheet <ArrowRight className="h-5 w-5" aria-hidden />
        </Button>
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {bill && rx
            ? "Both documents are read on this device. Nothing is stored."
            : !bill && !rx
              ? "Add both: the prescription gives the doses, the bill gives the exact medicines."
              : !rx
                ? "Now add the prescription — the doses come from it."
                : "Now add the bill — it tells us exactly which medicines were given."}
        </p>
      </div>

      <div className="mt-10 border-t border-slate-200 pt-6">
        <p className="text-center text-sm font-semibold text-slate-700">No documents handy? Try a sample (fictional data):</p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {sampleCases.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onSample(c.id);
                tilesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              aria-pressed={c.id === sampleId}
              className={cx(
                "group flex items-center gap-3 rounded-xl bg-white p-2 text-left ring-1 transition hover:shadow-md hover:ring-brand-600",
                c.id === sampleId ? "ring-2 ring-brand-600" : "ring-slate-200",
              )}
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
