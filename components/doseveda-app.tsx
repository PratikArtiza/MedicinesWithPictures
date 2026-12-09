"use client";

import { Bot, Cpu, Info, Pill as PillIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { APP } from "@/config/app";
import { parseBillText } from "@/lib/bill-parser";
import { prepareImage, runBrowserOcr } from "@/lib/client/image";
import { finalizeItems, reconcile, reconcileBillOnly, summarize, type ReconcileSummary } from "@/lib/crosscheck";
import { mockReader } from "@/lib/ai-provider";
import { compositionLabel, getSampleCase, localRegistry } from "@/lib/registry";
import { asset, STATIC_DEMO } from "@/lib/runtime";
import type { BillLine, DoseSchedule, LangCode, ReconciledItem, RxReadResult } from "@/lib/types";
import { AboutModal } from "./about-modal";
import { StepBill, type OcrSource } from "./step-bill";
import { StepCapture, type ImageSource } from "./step-capture";
import { StepConfirm } from "./step-confirm";
import { StepGuide } from "./step-guide";
import { cx } from "./ui";

type Step = 1 | 2 | 3 | 4;

interface AiStatus {
  provider: "mock" | "ollama" | "openai-compatible";
  model: string | null;
  crossCheckModel: string | null;
  endpointHost: string | null;
}

const STEPS: { n: Step; title: string; sub: string }[] = [
  { n: 1, title: "Capture", sub: "Bill + prescription" },
  { n: 2, title: "Read bill", sub: "OCR · privacy · registry" },
  { n: 3, title: "Cross-check", sub: "Confirm doses" },
  { n: 4, title: "Medicine guide", sub: "6 languages · FHIR" },
];

const MASK_FRACTION = 0.24;

export function DoseVedaApp() {
  const [step, setStep] = useState<Step>(1);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [billImg, setBillImg] = useState<ImageSource | null>(null);
  const [rxImg, setRxImg] = useState<ImageSource | null>(null);
  const [billText, setBillText] = useState("");
  const [ocrSource, setOcrSource] = useState<OcrSource | null>(null);
  const [ocrProgress, setOcrProgress] = useState<{ p: number; status: string } | null>(null);
  const [redact, setRedact] = useState(true);
  const [maskHeader, setMaskHeader] = useState(true);
  const [rxPreview, setRxPreview] = useState<string | null>(null);
  const [rxRead, setRxRead] = useState<RxReadResult | null>(null);
  const [items, setItems] = useState<ReconciledItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<LangCode>("en");
  const [aboutOpen, setAboutOpen] = useState(false);
  const [ai, setAi] = useState<AiStatus | null>(
    STATIC_DEMO ? { provider: "mock", model: null, crossCheckModel: null, endpointHost: null } : null,
  );

  useEffect(() => {
    if (STATIC_DEMO) return;
    fetch(asset("/api/ai-status"))
      .then((r) => r.json())
      .then(setAi)
      .catch(() => setAi({ provider: "mock", model: null, crossCheckModel: null, endpointHost: null }));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const billLines: BillLine[] = useMemo(() => (billText ? parseBillText(billText).lines : []), [billText]);
  const summary: ReconcileSummary | null = useMemo(() => (items.length ? summarize(items) : null), [items]);

  const reset = useCallback(() => {
    setStep(1);
    setCaseId(null);
    setBillImg(null);
    setRxImg(null);
    setBillText("");
    setOcrSource(null);
    setRxRead(null);
    setRxPreview(null);
    setItems([]);
    setError(null);
  }, []);

  function loadSample(id: string) {
    const c = getSampleCase(id);
    if (!c) return;
    setCaseId(id);
    setBillImg({ url: asset(c.images.bill), name: `${c.title} — bill (synthetic)` });
    setRxImg({ url: asset(c.images.rx), name: `${c.title} — prescription (synthetic)` });
    setBillText(c.precomputedBillOcr);
    setOcrSource("precomputed");
    setRxRead(null);
    setRxPreview(null);
    setItems([]);
    setError(null);
    setStep(2);
  }

  async function liveOcr() {
    if (!billImg) return;
    setError(null);
    setOcrProgress({ p: 0, status: "starting" });
    try {
      const text = await runBrowserOcr(billImg.url, (p, status) => setOcrProgress({ p, status }));
      setBillText(text);
      setOcrSource("live");
    } catch (e) {
      setError(
        `Live OCR could not run (${e instanceof Error ? e.message : "unknown error"}). Tesseract.js downloads its engine and language data on first use — check the internet connection or self-host them (see docs/DEPLOYMENT_GUIDE.md).`,
      );
    } finally {
      setOcrProgress(null);
    }
  }

  async function readAndCrossCheck() {
    setBusy(true);
    setError(null);
    try {
      const hints = billLines.map((l) => {
        const d = localRegistry.get(l.drugId);
        return {
          index: l.index,
          printed: l.raw.replace(/\s+/g, " ").slice(0, 150),
          brand: d?.brand,
          composition: d ? compositionLabel(d) : undefined,
          qty: l.qty,
        };
      });
      const provider = ai?.provider ?? "mock";
      let imageBase64: string | null = null;
      let mimeType: string | null = null;
      if (rxImg && provider !== "mock") {
        const prepared = await prepareImage(rxImg.url, { maskTopFraction: maskHeader ? MASK_FRACTION : 0 });
        imageBase64 = prepared.base64;
        mimeType = prepared.mimeType;
        setRxPreview(maskHeader ? prepared.dataUrl : null);
      } else if (rxImg && maskHeader) {
        setRxPreview((await prepareImage(rxImg.url, { maskTopFraction: MASK_FRACTION })).dataUrl);
      } else {
        setRxPreview(null);
      }
      let read: RxReadResult;
      if (STATIC_DEMO) {
        // Static GitHub Pages demo: no server — run the offline reader in the browser.
        read = await mockReader.read({ caseId, billHints: hints });
      } else {
        const res = await fetch(asset("/api/read-prescription"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ caseId, imageBase64, mimeType, billHints: hints }),
        });
        if (!res.ok) throw new Error(`Server responded ${res.status}`);
        read = (await res.json()) as RxReadResult;
      }
      setRxRead(read);
      const result =
        read.requiresManualEntry || read.items.length === 0 ? reconcileBillOnly(billLines) : reconcile(billLines, read);
      setItems(result.items);
      setStep(3);
    } catch (e) {
      setError(`Could not read the prescription: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function editSchedule(key: string, s: DoseSchedule) {
    setItems((prev) => finalizeItems(prev.map((i) => (i.key === key ? { ...i, schedule: s } : i))));
  }

  function confirmItem(key: string) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, confirmed: true } : i)));
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <button type="button" onClick={reset} className="flex items-center gap-2" aria-label={`${APP.name} home`}>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white">
              <PillIcon className="h-5 w-5" aria-hidden />
            </span>
            <span className="text-left">
              <span className="block text-lg font-extrabold leading-tight text-brand-900">{APP.name}</span>
              <span className="block text-xs text-slate-600">{APP.tagline}</span>
            </span>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <span
              className={cx(
                "hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 sm:inline-flex",
                ai?.provider === "mock" || !ai ? "bg-slate-50 text-slate-700 ring-slate-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200",
              )}
              title="Configured with AI_PROVIDER in .env"
            >
              {ai?.provider === "mock" || !ai ? <Cpu className="h-3.5 w-3.5" aria-hidden /> : <Bot className="h-3.5 w-3.5" aria-hidden />}
              {STATIC_DEMO
                ? "Static demo · no AI"
                : ai?.provider === "mock" || !ai
                ? "AI: off · rules + demo reads"
                : `AI: ${ai.provider} · ${ai.model}${ai.crossCheckModel ? ` + ${ai.crossCheckModel}` : ""}`}
            </span>
            <button
              type="button"
              onClick={() => setAboutOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <Info className="h-4 w-4" aria-hidden /> About &amp; Gov integration
            </button>
          </div>
        </div>
        <div className="bg-amber-50 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          Prototype for demonstration · synthetic sample data · not a medical device — always follow your doctor and
          pharmacist.{STATIC_DEMO && " This online demo runs entirely in your browser; AI reading needs a self-hosted deployment."}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <nav aria-label="Progress" className="mb-6 print:hidden">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((s) => {
              const state = s.n === step ? "current" : s.n < step ? "done" : "todo";
              return (
                <li
                  key={s.n}
                  className={cx(
                    "rounded-xl px-3 py-2 ring-1",
                    state === "current" && "bg-brand-700 text-white ring-brand-700",
                    state === "done" && "bg-brand-50 text-brand-900 ring-brand-100",
                    state === "todo" && "bg-white text-slate-500 ring-slate-200",
                  )}
                  aria-current={state === "current" ? "step" : undefined}
                >
                  <span className="block text-xs font-semibold opacity-80">Step {s.n}</span>
                  <span className="block font-bold">{s.title}</span>
                  <span className="block text-xs opacity-80">{s.sub}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        {error && (
          <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 print:hidden">
            {error}
          </div>
        )}

        {step === 1 && (
          <StepCapture
            bill={billImg}
            rx={rxImg}
            onBill={(v) => {
              setBillImg(v);
              setCaseId(null);
            }}
            onRx={(v) => {
              setRxImg(v);
              setCaseId(null);
            }}
            onSample={loadSample}
            onContinue={() => {
              setBillText("");
              setOcrSource(null);
              setStep(2);
            }}
          />
        )}

        {step === 2 && (
          <StepBill
            bill={billImg}
            text={billText}
            source={ocrSource}
            lines={billLines}
            ocrProgress={ocrProgress}
            redact={redact}
            onRedact={setRedact}
            onText={(v) => {
              setBillText(v);
              setOcrSource("typed");
            }}
            onLiveOcr={liveOcr}
            onBack={() => setStep(1)}
            onNext={readAndCrossCheck}
            busy={busy}
          />
        )}

        {step === 3 && (
          <StepConfirm
            rx={rxImg}
            rxImage={rxImg}
            rxPreview={rxPreview}
            maskHeader={maskHeader}
            onMaskHeader={setMaskHeader}
            read={rxRead}
            items={items}
            onEdit={editSchedule}
            onConfirm={confirmItem}
            onConfirmAll={() => setItems((prev) => prev.map((i) => ({ ...i, confirmed: true })))}
            onBack={() => setStep(2)}
            onNext={() => setStep(4)}
            onRetry={readAndCrossCheck}
          />
        )}

        {step === 4 && (
          <StepGuide
            items={items}
            summary={summary}
            advice={rxRead?.advice ?? null}
            lang={lang}
            onLang={setLang}
            onBack={() => setStep(3)}
            onRestart={reset}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 print:hidden">
        {APP.name} v{APP.version} · {APP.license} · by {APP.author} ·{" "}
        <a href={APP.repo} className="font-semibold text-brand-700 underline" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
