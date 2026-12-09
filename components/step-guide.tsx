"use client";

import { Braces, ChevronLeft, Copy, Download, IndianRupee, Languages, Printer, RotateCcw, Share2, Square, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { APP } from "@/config/app";
import type { ReconcileSummary } from "@/lib/crosscheck";
import { buildPrescriptionBundle } from "@/lib/fhir";
import { LANGUAGE_META, t } from "@/lib/i18n";
import { localRegistry } from "@/lib/registry";
import { LANGS, type LangCode, type ReconciledItem } from "@/lib/types";
import { GuideCard } from "./guide-card";
import { Button, Card, cx } from "./ui";

function scheduleSentence(item: ReconciledItem, lang: LangCode): string {
  const drug = localRegistry.get(item.drugId);
  if (!drug) return "";
  const s = item.schedule;
  const unit = t(lang, `unit_${drug.doseUnit}` as "unit_tablet");
  const parts: string[] = [];
  if (s.asNeeded) {
    parts.push(t(lang, "onlyWhenNeeded"));
    if (s.maxPerDay) parts.push(t(lang, "maxPerDay", { n: s.maxPerDay }));
  } else {
    if (s.morning) parts.push(`${t(lang, "morning")} ${s.morning} ${unit}`);
    if (s.afternoon) parts.push(`${t(lang, "afternoon")} ${s.afternoon} ${unit}`);
    if (s.night) parts.push(`${t(lang, "night")} ${s.night} ${unit}${s.bedtime ? ` (${t(lang, "atBedtime")})` : ""}`);
  }
  const food =
    s.food === "before"
      ? t(lang, "beforeFood")
      : s.food === "after"
        ? t(lang, "afterFood")
        : s.food === "with"
          ? t(lang, "withFood")
          : s.food === "empty"
            ? t(lang, "emptyStomach")
            : null;
  if (food) parts.push(food);
  parts.push(s.durationDays ? t(lang, "forDays", { n: s.durationDays }) : s.asNeeded ? "" : t(lang, "untilAdvised"));
  return parts.filter(Boolean).join(", ");
}

function shareText(items: ReconciledItem[], lang: LangCode): string {
  const lines = [`${t(lang, "guideTitle")} — ${APP.name}`, ""];
  items.forEach((item, i) => {
    const d = localRegistry.get(item.drugId);
    if (!d) return;
    lines.push(`${i + 1}. ${d.brand}: ${scheduleSentence(item, lang)}`);
  });
  lines.push("", t(lang, "disclaimer"));
  return lines.join("\n");
}

export function StepGuide({
  items,
  summary,
  advice,
  lang,
  onLang,
  onBack,
  onRestart,
}: {
  items: ReconciledItem[];
  summary: ReconcileSummary | null;
  advice: string | null;
  lang: LangCode;
  onLang: (l: LangCode) => void;
  onBack: () => void;
  onRestart: () => void;
}) {
  const [tab, setTab] = useState<"guide" | "fhir">("guide");
  const [scale, setScale] = useState(1);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [authoredOn] = useState(() => new Date().toISOString());
  const guideItems = useMemo(() => items.filter((i) => i.drugId), [items]);

  const bundle = useMemo(
    () => buildPrescriptionBundle({ items: guideItems, advice, authoredOn }),
    [guideItems, advice, authoredOn],
  );
  const bundleText = useMemo(() => JSON.stringify(bundle, null, 2), [bundle]);

  function readAloud() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = guideItems
      .map((item) => {
        const d = localRegistry.get(item.drugId)!;
        const salt = localRegistry.salt(d.saltId);
        return `${d.brand}. ${scheduleSentence(item, lang)}. ${salt ? `${t(lang, "whatFor")}: ${salt.purpose[lang]}` : ""}`;
      })
      .join(" ");
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGUAGE_META[lang].speech;
    u.rate = 0.9;
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-slate-200">
          <button
            type="button"
            onClick={() => setTab("guide")}
            className={cx("rounded-lg px-4 py-2 text-sm font-semibold", tab === "guide" ? "bg-brand-700 text-white" : "text-slate-700")}
          >
            Patient medicine guide
          </button>
          <button
            type="button"
            onClick={() => setTab("fhir")}
            className={cx("inline-flex items-center gap-1 rounded-lg px-4 py-2 text-sm font-semibold", tab === "fhir" ? "bg-brand-700 text-white" : "text-slate-700")}
          >
            <Braces className="h-4 w-4" aria-hidden /> ABDM / FHIR record
          </button>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onBack}>
            <ChevronLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
          <Button variant="secondary" onClick={onRestart}>
            <RotateCcw className="h-4 w-4" aria-hidden /> New
          </Button>
        </div>
      </div>

      {tab === "guide" ? (
        <>
          <Card className="p-4 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <Languages className="h-5 w-5 text-brand-700" aria-hidden />
              {LANGS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onLang(l)}
                  lang={l}
                  className={cx(
                    "rounded-full px-3 py-1.5 text-sm font-semibold ring-1",
                    l === lang ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-slate-800 ring-slate-300 hover:bg-brand-50",
                  )}
                >
                  {LANGUAGE_META[l].label}
                </button>
              ))}
              <span className="ml-auto flex items-center gap-1 text-sm text-slate-700">
                {t(lang, "textSize")}
                {[1, 1.15, 1.3].map((v, i) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={`Text size ${i + 1}`}
                    onClick={() => setScale(v)}
                    className={cx("rounded-md px-2 py-1 font-bold ring-1", scale === v ? "bg-brand-700 text-white ring-brand-700" : "ring-slate-300")}
                    style={{ fontSize: `${0.75 + i * 0.15}rem` }}
                  >
                    A
                  </button>
                ))}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden /> {t(lang, "print")}
              </Button>
              <a
                className="inline-flex items-center gap-2 rounded-lg bg-[#1f8f4e] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17723d]"
                href={`https://wa.me/?text=${encodeURIComponent(shareText(guideItems, lang))}`}
                target="_blank"
                rel="noreferrer"
              >
                <Share2 className="h-4 w-4" aria-hidden /> {t(lang, "share")}
              </a>
              <Button variant="secondary" onClick={readAloud}>
                {speaking ? <Square className="h-4 w-4" aria-hidden /> : <Volume2 className="h-4 w-4" aria-hidden />}
                {speaking ? t(lang, "stopReading") : t(lang, "readAloud")}
              </Button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              WhatsApp sharing sends only medicine names and timings — no patient details. Read-aloud uses your
              device&apos;s voices; BHASHINI TTS can be plugged in for all 22 scheduled languages.
            </p>
          </Card>

          <div lang={lang} className="guide-scale space-y-4" style={{ ["--guide-scale" as string]: scale }}>
            <header className="rounded-2xl bg-brand-700 p-5 text-white print:bg-white print:text-black print:ring-1 print:ring-slate-300">
              <p className="text-[0.8em] font-semibold uppercase tracking-wide opacity-80">{APP.name}</p>
              <h2 className="text-[1.6em] font-bold leading-tight">{t(lang, "guideTitle")}</h2>
              <p className="text-[0.95em] opacity-90">
                {t(lang, "guideSubtitle")} · {t(lang, "medicinesCount", { n: guideItems.length })}
              </p>
            </header>

            {summary && summary.savingsInr > 0 && (
              <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200">
                <IndianRupee className="h-6 w-6 shrink-0" aria-hidden />
                <p className="text-[0.95em] font-semibold">{t(lang, "savingsNote", { amount: Math.round(summary.savingsInr) })}</p>
              </div>
            )}

            {guideItems.map((item) => (
              <GuideCard
                key={item.key}
                item={item}
                lang={lang}
                photo={photos[item.key]}
                onPhoto={(url) => setPhotos((p) => ({ ...p, [item.key]: url }))}
              />
            ))}

            <footer className="space-y-1 rounded-2xl bg-white p-4 text-[0.85em] text-slate-700 ring-1 ring-slate-200">
              <p className="font-semibold">{t(lang, "disclaimer")}</p>
              <p className="text-[0.9em] text-amber-800">{t(lang, "draftNotice")}</p>
              <p className="text-[0.8em] text-slate-500">
                {APP.name} {APP.version} · {APP.status}
              </p>
            </footer>
          </div>
        </>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div>
              <h2 className="font-bold text-slate-900">HL7 FHIR R4 — ABDM PrescriptionRecord (document Bundle)</h2>
              <p className="text-xs text-slate-600">
                Composition (SNOMED CT 440545006) first, then Patient, Practitioner and one MedicationRequest per
                medicine. Pseudonymised. Medicine coding from the ABDM Drug Registry is a TODO — validate with the
                official IG before use.
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(bundleText);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                <Copy className="h-4 w-4" aria-hidden /> {copied ? "Copied" : "Copy"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const blob = new Blob([bundleText], { type: "application/fhir+json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = "prescription-record.fhir.json";
                  a.click();
                }}
              >
                <Download className="h-4 w-4" aria-hidden /> Download
              </Button>
            </div>
          </div>
          <pre className="max-h-[70vh] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-200">{bundleText}</pre>
        </Card>
      )}
    </div>
  );
}
