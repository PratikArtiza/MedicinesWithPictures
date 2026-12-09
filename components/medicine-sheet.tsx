"use client";

import { BedDouble, CircleHelp, IndianRupee, Moon, Pill, ShieldAlert, Sun, Sunrise, Utensils } from "lucide-react";
import { APP } from "@/config/app";
import { t } from "@/lib/i18n";
import { itemLabel } from "@/lib/item-label";
import { compositionLabel, localRegistry } from "@/lib/registry";
import type { DoseSchedule, DoseUnit, LangCode, ReconciledItem } from "@/lib/types";
import { PillVisual } from "./pill-visual";
import { cx } from "./ui";
import { usePillPhoto } from "./use-pill-photos";

/**
 * The printable medicine sheet a pharmacist hands to the patient:
 * a picture of each medicine, when to take it, and one or two lines about it.
 * Every top-level block carries [data-pdf-block] so the PDF export can place
 * whole medicines on A4 pages without cutting them in half.
 */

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

const fmt = (n: number) => (n === 0.5 ? "½" : String(n));

function DoseStrip({ schedule, doseUnit, lang }: { schedule: DoseSchedule; doseUnit: DoseUnit | null; lang: LangCode }) {
  const unit = t(lang, doseUnit ? (`unit_${doseUnit}` as "unit_tablet") : "unit_dose");
  const food = foodLabel(lang, schedule);
  const duration = schedule.durationDays ? t(lang, "forDays", { n: schedule.durationDays }) : t(lang, "untilAdvised");

  if (schedule.asNeeded) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-violet-100 px-3 py-2 font-bold text-violet-900">{t(lang, "onlyWhenNeeded")}</span>
        {schedule.maxPerDay && <span className="text-[0.9em] text-violet-900">{t(lang, "maxPerDay", { n: schedule.maxPerDay })}</span>}
      </div>
    );
  }
  if (!schedule.morning && !schedule.afternoon && !schedule.night) {
    return <p className="rounded-lg bg-slate-100 px-3 py-2 text-[0.9em] font-semibold text-slate-700">{t(lang, "doseNotSet")}</p>;
  }
  const slots = [
    { n: schedule.morning, Icon: Sunrise, label: t(lang, "morning"), on: "bg-amber-100 text-amber-950 ring-amber-300" },
    { n: schedule.afternoon, Icon: Sun, label: t(lang, "afternoon"), on: "bg-orange-100 text-orange-950 ring-orange-300" },
    { n: schedule.night, Icon: Moon, label: t(lang, "night"), on: "bg-indigo-100 text-indigo-950 ring-indigo-300" },
  ];
  return (
    <div className="flex flex-wrap items-stretch gap-2">
      {slots.map(({ n, Icon, label, on }, i) => (
        <div
          key={label}
          className={cx(
            "flex min-w-[6.2em] items-center gap-2 rounded-lg px-2.5 py-1.5 ring-1",
            n ? on : "bg-white text-slate-300 ring-slate-200",
          )}
        >
          <Icon className="h-5 w-5 shrink-0" aria-hidden />
          <div className="leading-tight">
            <div className="text-[0.75em] font-semibold">{label}</div>
            <div className="font-bold">
              {n ? `${fmt(n)} ${unit}` : "—"}
              {i === 2 && n > 0 && schedule.bedtime && <BedDouble className="ml-1 inline h-4 w-4" aria-label={t(lang, "atBedtime")} />}
            </div>
          </div>
        </div>
      ))}
      <div className="flex flex-col justify-center gap-1 text-[0.85em]">
        {food && (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
            <Utensils className="h-4 w-4" aria-hidden /> {food}
          </span>
        )}
        <span className="font-medium text-slate-700">{duration}</span>
      </div>
    </div>
  );
}

function MedicineRow({
  item,
  index,
  lang,
  photo,
}: {
  item: ReconciledItem;
  index: number;
  lang: LangCode;
  photo?: string;
}) {
  const drug = localRegistry.get(item.drugId);
  const label = itemLabel(item);
  const ownedPhoto = usePillPhoto(item.drugId);
  const salt = drug ? localRegistry.salt(drug.saltId) : undefined;
  const prescribed = localRegistry.get(item.prescribed?.drugId);
  const substituted = drug && prescribed && prescribed.id !== drug.id;
  const short = item.flags.some((f) => f.code === "QTY_SHORT") && item.runsOutOnDay != null;
  const picture = photo ?? ownedPhoto;

  return (
    <section data-pdf-block className="flex gap-4 border-b border-slate-200 bg-white px-5 py-4 last:border-b-0">
      <div className="flex w-36 shrink-0 flex-col items-center justify-center gap-1">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt={label.name} className="h-24 w-36 rounded-lg object-cover ring-1 ring-slate-300" />
        ) : drug ? (
          <>
            <PillVisual drug={drug} size={132} />
            <span className="text-center text-[0.62em] italic leading-tight text-slate-500">{t(lang, "illustrative")}</span>
          </>
        ) : (
          <>
            <span className="flex h-24 w-36 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400">
              <Pill className="h-10 w-10" aria-hidden />
            </span>
            <span className="text-center text-[0.62em] italic leading-tight text-slate-500">{t(lang, "noPicture")}</span>
          </>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-[1.2em] font-extrabold leading-tight text-slate-900">
            <span className="mr-2 text-slate-400">{index + 1}.</span>
            {label.name}
          </h3>
          {drug && (drug.schedule === "H" || drug.schedule === "H1") && (
            <span className="inline-flex items-center gap-1 text-[0.72em] font-semibold text-red-800">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
              {t(lang, drug.schedule === "H1" ? "scheduleH1" : "scheduleH")}
            </span>
          )}
        </div>
        {drug && (
          <p className="-mt-1 text-[0.8em] text-slate-500">
            {compositionLabel(drug)}
            {substituted && (
              <span className="ml-2 font-semibold text-emerald-800">· {t(lang, "genericSubstitute", { brand: prescribed!.brand })}</span>
            )}
          </p>
        )}
        <DoseStrip schedule={item.schedule} doseUnit={label.unit} lang={lang} />
        {salt ? (
          <p className="text-[0.92em] leading-snug text-slate-800">
            <b>{t(lang, "whatFor")}:</b> {salt.purpose[lang]} <span className="text-slate-600">· {salt.cautions[lang][0]}</span>
          </p>
        ) : (
          !drug && (
            <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-1.5 text-[0.88em] text-amber-950 ring-1 ring-amber-200">
              <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {t(lang, "notInList")}
            </p>
          )
        )}
        {short && (
          <p className="rounded-md bg-red-50 px-3 py-1.5 text-[0.85em] font-semibold text-red-800 ring-1 ring-red-200">
            {t(lang, "supplyShort", { billed: item.billedQty!, needed: item.expectedQty!, day: item.runsOutOnDay! })}
          </p>
        )}
      </div>
    </section>
  );
}

export interface SheetMeta {
  patientName: string;
  pharmacyName: string;
  date: string;
}

export function MedicineSheet({
  items,
  lang,
  photos,
  meta,
  savingsInr,
  className,
}: {
  items: ReconciledItem[];
  lang: LangCode;
  photos: Record<string, string>;
  meta: SheetMeta;
  savingsInr: number;
  className?: string;
}) {
  // Every medicine stays on the sheet, including ones not in the registry.
  const rows = items.filter((i) => itemLabel(i).name);
  return (
    <div lang={lang} className={cx("overflow-hidden rounded-xl bg-white text-slate-900 shadow-sm ring-1 ring-slate-300", className)}>
      <header data-pdf-block className="border-b-4 border-brand-700 bg-white px-5 pb-3 pt-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.75em] font-bold uppercase tracking-wider text-brand-700">{meta.pharmacyName || APP.name}</p>
            <h2 className="text-[1.6em] font-extrabold leading-tight">{t(lang, "guideTitle")}</h2>
            <p className="text-[0.85em] text-slate-600">{t(lang, "guideSubtitle")}</p>
          </div>
          <dl className="shrink-0 text-right text-[0.85em]">
            <div>
              <dt className="inline text-slate-500">{t(lang, "patientLabel")}: </dt>
              <dd className="inline font-semibold">{meta.patientName || "________________"}</dd>
            </div>
            <div>
              <dt className="inline text-slate-500">{t(lang, "dateLabel")}: </dt>
              <dd className="inline font-semibold">{meta.date}</dd>
            </div>
            <div className="text-slate-500">{t(lang, "medicinesCount", { n: rows.length })}</div>
          </dl>
        </div>
        {savingsInr > 0 && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-1 text-[0.85em] font-semibold text-emerald-900 ring-1 ring-emerald-200">
            <IndianRupee className="h-4 w-4" aria-hidden />
            {t(lang, "savingsNote", { amount: Math.round(savingsInr) })}
          </p>
        )}
      </header>

      {rows.length === 0 ? (
        <p className="p-8 text-center text-slate-500">Medicines you add in the pharmacist check will appear here.</p>
      ) : (
        rows.map((item, i) => <MedicineRow key={item.key} item={item} index={i} lang={lang} photo={photos[item.key]} />)
      )}

      <footer data-pdf-block className="space-y-1 border-t border-slate-200 bg-slate-50 px-5 py-3 text-[0.75em] text-slate-600">
        <p className="font-semibold text-slate-800">{t(lang, "disclaimer")}</p>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <span>
            {t(lang, "draftNotice")} · {APP.name}
          </span>
          <span className="text-slate-700">
            {t(lang, "pharmacistLabel")}: ____________________
          </span>
        </div>
      </footer>
    </div>
  );
}
