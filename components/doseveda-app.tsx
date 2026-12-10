"use client";

import { ArrowLeft, Check, Download, Info, LoaderCircle, Pill as PillIcon, Printer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { APP } from "@/config/app";
import { mockReader } from "@/lib/ai-provider";
import { itemLabel } from "@/lib/item-label";
import { parseBillText } from "@/lib/bill-parser";
import { prepareImage, runBrowserOcr } from "@/lib/client/image";
import { downloadSheetPdf } from "@/lib/client/pdf";
import { EMPTY_SCHEDULE } from "@/lib/dosage";
import { finalizeItems, reconcile, reconcileBillOnly, summarize } from "@/lib/crosscheck";
import { LANGUAGE_META } from "@/lib/i18n";
import { compositionLabel, getSampleCase, localRegistry } from "@/lib/registry";
import { asset, STATIC_DEMO } from "@/lib/runtime";
import { LANGS, type DoseSchedule, type LangCode, type ReconciledItem, type RxReadResult } from "@/lib/types";
import { AboutModal } from "./about-modal";
import { CheckPanel } from "./check-panel";
import { MedicineSheet, type SheetMeta } from "./medicine-sheet";
import { Button, cx } from "./ui";
import { UploadScreen, type ImageSource } from "./upload-screen";

type Phase = "upload" | "working" | "result";

interface AiStatus {
  provider: "mock" | "ollama" | "openai-compatible";
  model: string | null;
}

const MASK_FRACTION = 0.24;
const TODAY = () => new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" });

export function DoseVedaApp() {
  const [phase, setPhase] = useState<Phase>("upload");
  const [billImg, setBillImg] = useState<ImageSource | null>(null);
  const [rxImg, setRxImg] = useState<ImageSource | null>(null);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [billText, setBillText] = useState("");
  const [progress, setProgress] = useState<string[]>([]);
  const [read, setRead] = useState<RxReadResult | null>(null);
  const [items, setItems] = useState<ReconciledItem[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<SheetMeta>({ patientName: "", pharmacyName: "", date: "" });
  const [lang, setLang] = useState<LangCode>("en");
  const [error, setError] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(STATIC_DEMO ? { provider: "mock", model: null } : null);
  const pdfRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (STATIC_DEMO) return;
    fetch(asset("/api/ai-status"))
      .then((r) => r.json())
      .then(setAi)
      .catch(() => setAi({ provider: "mock", model: null }));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [phase]);

  const summary = useMemo(() => (items.length ? summarize(items) : null), [items]);
  const pending = items.filter((i) => i.needsConfirmation && !i.confirmed).length;
  // Every medicine with a name is printed, including ones not in the registry.
  const sheetItems = items.filter((i) => itemLabel(i).name);

  function reset() {
    setPhase("upload");
    setBillImg(null);
    setRxImg(null);
    setSampleId(null);
    setBillText("");
    setRead(null);
    setItems([]);
    setPhotos({});
    setMeta({ patientName: "", pharmacyName: "", date: "" });
    setError(null);
  }

  async function run(source: { caseId: string | null; bill: ImageSource; rx: ImageSource; precomputedText?: string }) {
    setPhase("working");
    setError(null);
    setProgress([]);
    const log = (s: string) => setProgress((p) => [...p, s]);
    try {
      // 1. Bill → text (on this device)
      let text = source.precomputedText ?? "";
      if (!text && source.bill.text) {
        // An e-bill PDF carries its own text: exact, so no OCR is needed.
        text = source.bill.text;
        log("Read the text inside the bill PDF");
      } else if (!text) {
        log("Reading the bill on this device…");
        try {
          text = await runBrowserOcr(source.bill.url);
        } catch {
          text = "";
        }
      } else {
        log("Reading the bill…");
      }
      setBillText(text);
      const lines = parseBillText(text).lines;
      log(
        lines.length
          ? `Found ${lines.length} medicine${lines.length > 1 ? "s" : ""} on the bill`
          : "No medicines found on the bill — you can add them by name",
      );

      // 2. Prescription
      const provider = ai?.provider ?? "mock";
      const hints = lines.map((l) => {
        const d = localRegistry.get(l.drugId);
        return {
          index: l.index,
          printed: l.raw.replace(/\s+/g, " ").slice(0, 150),
          brand: d?.brand,
          composition: d ? compositionLabel(d) : undefined,
          qty: l.qty,
        };
      });
      let rxRead: RxReadResult;
      if (!STATIC_DEMO && provider !== "mock") {
        log("Reading the handwriting with the self-hosted AI…");
        const prepared = await prepareImage(source.rx.url, { maskTopFraction: MASK_FRACTION });
        const res = await fetch(asset("/api/read-prescription"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ caseId: source.caseId, imageBase64: prepared.base64, mimeType: prepared.mimeType, billHints: hints }),
        });
        if (!res.ok) throw new Error(`Server responded ${res.status}`);
        rxRead = (await res.json()) as RxReadResult;
      } else {
        log(source.caseId ? "Reading the prescription…" : "No AI connected — the pharmacist sets the doses");
        rxRead = await mockReader.read({ caseId: source.caseId, billHints: hints });
      }
      setRead(rxRead);

      // 3. Cross-check
      log("Checking doses and quantities…");
      const result = rxRead.requiresManualEntry || rxRead.items.length === 0 ? reconcileBillOnly(lines) : reconcile(lines, rxRead);
      setItems(result.items);
      setPhotos({});
      setMeta((m) => ({ ...m, date: getSampleCase(source.caseId)?.pharmacy.date ?? TODAY() }));
      setPhase("result");
    } catch (e) {
      setError(`Something went wrong: ${e instanceof Error ? e.message : String(e)}`);
      setPhase("upload");
    }
  }

  /** Load a sample's prescription and bill into the two boxes, so the user sees them before creating the sheet. */
  function loadSample(id: string) {
    const c = getSampleCase(id);
    if (!c) return;
    setBillImg({ url: asset(c.images.bill), name: `${c.title} — bill` });
    setRxImg({ url: asset(c.images.rx), name: `${c.title} — prescription` });
    setSampleId(id);
    setError(null);
  }

  function create() {
    if (!billImg || !rxImg) return;
    const c = sampleId ? getSampleCase(sampleId) : undefined;
    void run(
      c
        ? { caseId: c.id, bill: billImg, rx: rxImg, precomputedText: c.precomputedBillOcr }
        : { caseId: null, bill: billImg, rx: rxImg },
    );
  }

  function reparse(text: string) {
    setBillText(text);
    const lines = parseBillText(text).lines;
    // The reader's bill-line hints refer to the old bill text, so drop them before re-pairing.
    const fresh = read ? { ...read, items: read.items.map((i) => ({ ...i, matchedBillIndex: null })) } : null;
    const result = fresh && !fresh.requiresManualEntry && fresh.items.length ? reconcile(lines, fresh) : reconcileBillOnly(lines);
    setItems(result.items);
  }

  function edit(key: string, s: DoseSchedule) {
    setItems((prev) => finalizeItems(prev.map((i) => (i.key === key ? { ...i, schedule: s } : i))));
  }

  function addMedicine(drugId: string) {
    setItems((prev) =>
      finalizeItems([
        ...prev,
        {
          key: `added-${Date.now()}`,
          prescribed: null,
          dispensed: null,
          drugId,
          schedule: { ...EMPTY_SCHEDULE },
          billedQty: null,
          expectedQty: null,
          runsOutOnDay: null,
          flags: [],
          status: "ok",
          needsConfirmation: false,
          confirmed: false,
        },
      ]),
    );
  }

  async function downloadPdf() {
    if (!pdfRef.current) return;
    setPdfBusy(true);
    setError(null);
    try {
      const base = (meta.patientName || "medicine-sheet").replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-");
      await downloadSheetPdf(pdfRef.current, `${base || "medicine-sheet"}-${lang}.pdf`);
    } catch (e) {
      console.error(e);
      setError("Could not create the PDF on this device. Use Print → Save as PDF instead.");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <button type="button" onClick={reset} className="flex items-center gap-2" aria-label={`${APP.name} home`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white">
              <PillIcon className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-lg font-extrabold text-brand-900">{APP.name}</span>
          </button>
          <span className="hidden text-sm text-slate-500 sm:inline">{APP.tagline}</span>
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Info className="h-4 w-4" aria-hidden /> About
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {error && (
          <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 print:hidden">
            {error}
          </div>
        )}

        {phase === "upload" && (
          <UploadScreen
            rx={rxImg}
            bill={billImg}
            onRx={(v) => {
              setRxImg(v);
              setSampleId(null);
            }}
            onBill={(v) => {
              setBillImg(v);
              setSampleId(null);
            }}
            onCreate={create}
            onSample={loadSample}
            sampleId={sampleId}
          />
        )}

        {phase === "working" && (
          <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center gap-3">
              <LoaderCircle className="h-6 w-6 animate-spin text-brand-700" aria-hidden />
              <h2 className="text-lg font-bold">Preparing the medicine sheet…</h2>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-700">
              {progress.map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          </div>
        )}

        {phase === "result" && (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
              <Button variant="secondary" onClick={reset}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> New
              </Button>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Language">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l}
                    onClick={() => setLang(l)}
                    className={cx(
                      "rounded-full px-3 py-1.5 text-sm font-semibold ring-1",
                      l === lang ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-slate-800 ring-slate-300 hover:bg-brand-50",
                    )}
                  >
                    {LANGUAGE_META[l].label}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" onClick={() => window.print()} disabled={pending > 0}>
                  <Printer className="h-4 w-4" aria-hidden /> Print
                </Button>
                <Button onClick={downloadPdf} disabled={pending > 0 || pdfBusy || sheetItems.length === 0}>
                  {pdfBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
                  Download PDF
                </Button>
              </div>
              {pending > 0 && (
                <p className="w-full text-right text-xs font-semibold text-amber-800">
                  Check {pending} highlighted item{pending > 1 ? "s" : ""} first — then download or print.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
              <aside className="print:hidden">
                <CheckPanel
                  items={items}
                  read={read}
                  rxImageUrl={rxImg?.url ?? null}
                  billImageUrl={billImg?.url ?? null}
                  billText={billText}
                  meta={meta}
                  photos={photos}
                  onMeta={setMeta}
                  onEdit={edit}
                  onConfirm={(key, v) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, confirmed: v } : i)))}
                  onPhoto={(key, url) => setPhotos((p) => ({ ...p, [key]: url }))}
                  onRemove={(key) => setItems((prev) => finalizeItems(prev.filter((i) => i.key !== key)))}
                  onAdd={addMedicine}
                  onReparse={reparse}
                />
              </aside>
              <section aria-label="Medicine sheet preview">
                <MedicineSheet items={items} lang={lang} photos={photos} meta={meta} savingsInr={summary?.savingsInr ?? 0} />
              </section>
            </div>

            {/* Fixed-width copy used for the PDF, so the file looks the same from a phone or a desktop. */}
            <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0 w-[794px] print:hidden">
              <div ref={pdfRef}>
                <MedicineSheet
                  items={items}
                  lang={lang}
                  photos={photos}
                  meta={meta}
                  savingsInr={summary?.savingsInr ?? 0}
                  className="rounded-none shadow-none ring-0"
                />
              </div>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 print:hidden">
        {STATIC_DEMO ? "Online demo — runs entirely in your browser. " : ""}Prototype · synthetic sample data · not a medical device ·{" "}
        {APP.name} v{APP.version} by {APP.author} ·{" "}
        <a href={APP.repo} className="font-semibold text-brand-700 underline" target="_blank" rel="noreferrer">
          Source
        </a>
      </footer>

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
