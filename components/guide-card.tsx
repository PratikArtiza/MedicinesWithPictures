"use client";

import { BedDouble, Camera, Moon, ShieldAlert, Sun, Sunrise, Utensils } from "lucide-react";
import { t } from "@/lib/i18n";
import { compositionLabel, localRegistry } from "@/lib/registry";
import type { DoseSchedule, DrugRecord, LangCode, ReconciledItem } from "@/lib/types";
import { PillVisual } from "./pill-visual";
import { usePillPhoto } from "./use-pill-photos";
import { cx } from "./ui";

function unitLabel(lang: LangCode, drug: DrugRecord): string {
  return t(lang, `unit_${drug.doseUnit}` as "unit_tablet");
}

function foodLabel(lang: LangCode, s: DoseSchedule): string | null {
  switch (s.food) {
    case "before":
      return t(lang, "beforeFood");
    case "after":
      return t(lang, "afterFood");
    case "with":
      return t(lang, "withFood");
    case "empty":
      return t(lang, "emptyStomach");
    default:
      return null;
  }
}

function fmt(n: number) {
  return n === 0.5 ? "½" : String(n);
}

export function DoseTimeline({ schedule, drug, lang }: { schedule: DoseSchedule; drug: DrugRecord; lang: LangCode }) {
  const food = foodLabel(lang, schedule);
  if (schedule.asNeeded) {
    return (
      <div className="rounded-xl bg-violet-50 p-3 ring-1 ring-violet-200">
        <p className="font-semibold text-violet-900">{t(lang, "onlyWhenNeeded")}</p>
        {schedule.maxPerDay && <p className="text-sm text-violet-900">{t(lang, "maxPerDay", { n: schedule.maxPerDay })}</p>}
      </div>
    );
  }
  const slots = [
    { key: "morning", n: schedule.morning, Icon: Sunrise, label: t(lang, "morning"), tone: "bg-amber-50 ring-amber-200 text-amber-900" },
    { key: "afternoon", n: schedule.afternoon, Icon: Sun, label: t(lang, "afternoon"), tone: "bg-orange-50 ring-orange-200 text-orange-900" },
    { key: "night", n: schedule.night, Icon: Moon, label: t(lang, "night"), tone: "bg-indigo-50 ring-indigo-200 text-indigo-900" },
  ];
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {slots.map(({ key, n, Icon, label, tone }) => (
          <div
            key={key}
            className={cx(
              "flex flex-col items-center rounded-xl p-2 text-center ring-1",
              n ? tone : "bg-slate-50 text-slate-400 ring-slate-200",
            )}
          >
            <Icon className="h-6 w-6" aria-hidden />
            <span className="text-[0.8em] font-medium">{label}</span>
            <span className={cx("mt-1 text-[1.6em] font-bold leading-none", !n && "opacity-40")}>{n ? fmt(n) : "—"}</span>
            {n ? <span className="text-[0.75em]">{unitLabel(lang, drug)}</span> : <span className="text-[0.75em]">&nbsp;</span>}
            {key === "night" && n > 0 && schedule.bedtime && (
              <span className="mt-1 inline-flex items-center gap-1 text-[0.7em] font-semibold">
                <BedDouble className="h-3.5 w-3.5" aria-hidden /> {t(lang, "atBedtime")}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[0.85em]">
        {food && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-900 ring-1 ring-emerald-200">
            <Utensils className="h-4 w-4" aria-hidden /> {food}
          </span>
        )}
        <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-800">
          {schedule.durationDays ? t(lang, "forDays", { n: schedule.durationDays }) : t(lang, "untilAdvised")}
        </span>
      </div>
    </div>
  );
}

export function GuideCard({
  item,
  lang,
  photo,
  onPhoto,
}: {
  item: ReconciledItem;
  lang: LangCode;
  photo?: string;
  onPhoto: (url: string) => void;
}) {
  const drug = localRegistry.get(item.drugId);
  const stockPhoto = usePillPhoto(item.drugId);
  if (!drug) return null;
  const salt = localRegistry.salt(drug.saltId);
  const prescribed = localRegistry.get(item.prescribed?.drugId);
  const isGenericSub = prescribed && prescribed.id !== drug.id;
  const short = item.flags.find((f) => f.code === "QTY_SHORT");

  return (
    <article className="print-break-avoid rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col items-center gap-1">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt={`Photo of ${drug.brand}`} className="h-20 w-28 rounded-lg object-cover ring-1 ring-slate-300" />
          ) : stockPhoto ? (
            // Owned photo from public/pill-photos (see README there)
            // eslint-disable-next-line @next/next/no-img-element
            <img src={stockPhoto} alt={`Photo of ${drug.brand}`} className="h-20 w-28 rounded-lg object-cover ring-1 ring-slate-300" />
          ) : (
            <PillVisual drug={drug} />
          )}
          <label className="inline-flex cursor-pointer items-center gap-1 text-[0.7em] font-semibold text-brand-700 print:hidden">
            <Camera className="h-3.5 w-3.5" aria-hidden />
            {t(lang, "addPhoto")}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPhoto(URL.createObjectURL(f));
              }}
            />
          </label>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.25em] font-bold leading-tight text-slate-900">{drug.brand}</h3>
          <p className="text-[0.85em] text-slate-600">{compositionLabel(drug)}</p>
          {isGenericSub && (
            <p className="mt-1 text-[0.85em] font-semibold text-emerald-800">
              {t(lang, "genericSubstitute", { brand: prescribed!.brand })}
            </p>
          )}
          {!drug.isJanAushadhi && drug.janAushadhi && (
            <p className="mt-1 text-[0.8em] text-emerald-800">
              {t(lang, "janAushadhiAvailable", { code: drug.janAushadhi.code })}
            </p>
          )}
          {(drug.schedule === "H" || drug.schedule === "H1") && (
            <p className="mt-1 inline-flex items-center gap-1 text-[0.75em] font-semibold text-red-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
              {t(lang, drug.schedule === "H1" ? "scheduleH1" : "scheduleH")}
            </p>
          )}
          {!photo && !stockPhoto && <p className="mt-1 text-[0.7em] italic text-slate-500">{t(lang, "illustrative")}</p>}
        </div>
      </div>

      <div className="mt-4">
        <h4 className="mb-2 text-[0.8em] font-bold uppercase tracking-wide text-slate-500">{t(lang, "whenToTake")}</h4>
        <DoseTimeline schedule={item.schedule} drug={drug} lang={lang} />
      </div>

      {short && item.expectedQty != null && item.billedQty != null && item.runsOutOnDay != null && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-[0.9em] font-semibold text-red-800 ring-1 ring-red-200">
          {t(lang, "supplyShort", { billed: item.billedQty, needed: item.expectedQty, day: item.runsOutOnDay })}
        </p>
      )}

      {salt && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <h4 className="text-[0.8em] font-bold uppercase tracking-wide text-slate-500">{t(lang, "whatFor")}</h4>
            <p className="mt-1 text-[0.95em] text-slate-800">{salt.purpose[lang]}</p>
          </div>
          <div>
            <h4 className="text-[0.8em] font-bold uppercase tracking-wide text-slate-500">{t(lang, "important")}</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-[0.95em] text-slate-800">
              {salt.cautions[lang].map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}
