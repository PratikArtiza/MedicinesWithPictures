"use client";

import type { ReactNode } from "react";
import { BookOpen, Landmark, Lock, Network, ShieldAlert, Sparkles, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { APP } from "@/config/app";
import { registryMeta } from "@/lib/registry";

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
        <span className="text-brand-700">{icon}</span>
        {title}
      </h3>
      <div className="space-y-2 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

export function AboutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-[min(920px,94vw)] rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/60"
      aria-labelledby="about-title"
    >
      <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <h2 id="about-title" className="text-xl font-bold text-slate-900">
          About {APP.name} &amp; Government integration
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="max-h-[75vh] space-y-6 overflow-y-auto px-6 py-5">
        <Section icon={<Sparkles className="h-5 w-5" />} title="The idea in one line">
          <p>
            Indian pharmacy bills are printed — the pharmacist has already decoded the doctor&apos;s handwriting. {APP.name}{" "}
            uses that printed bill as a <b>grounding hint</b> to read the handwritten prescription, cross-checks the
            two, and gives the patient a visual medicine guide in their own language.
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li><b>Upload</b> the prescription and the pharmacy bill, as photos or PDFs (or load a sample case). Both are needed: the prescription gives the doses, the bill gives the exact medicines.</li>
            <li><b>Read the bill</b> on the device and match each medicine to the drug registry.</li>
            <li><b>Pharmacist check:</b> doses, quantities and substitutions are cross-checked; anything uncertain is confirmed with one tap.</li>
            <li><b>Medicine sheet:</b> a picture of each medicine, when to take it and what it is for — download as PDF or print, in 6 languages. An ABDM-style FHIR record is available too.</li>
          </ol>
        </Section>

        <Section icon={<Network className="h-5 w-5" />} title="Works without AI — better with self-hosted AI">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-1 pr-4"></th>
                  <th className="py-1 pr-4">Without AI (default)</th>
                  <th className="py-1">With self-hosted AI</th>
                </tr>
              </thead>
              <tbody className="align-top">
                <tr className="border-t border-slate-100">
                  <td className="py-2 pr-4 font-semibold">Bill</td>
                  <td className="py-2 pr-4">On-device OCR + fuzzy matching + rules</td>
                  <td className="py-2">Same</td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="py-2 pr-4 font-semibold">Prescription</td>
                  <td className="py-2 pr-4">Patient / pharmacist picks the dose from simple menus</td>
                  <td className="py-2">Vision model reads handwriting, grounded by the bill; two-model cross-check optional</td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="py-2 pr-4 font-semibold">Cost</td>
                  <td className="py-2 pr-4">Zero — runs on any phone or PC</td>
                  <td className="py-2">Zero per scan; needs a GPU server (state data centre, hospital, NIC)</td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="py-2 pr-4 font-semibold">Best for</td>
                  <td className="py-2 pr-4">Pharmacy counters, low-resource clinics, offline areas</td>
                  <td className="py-2">High-volume OPDs, Jan Aushadhi Kendras, patient self-service</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Safety rules never depend on AI: quantity checks, strength mismatches, generic equivalence and spacing rules
            are deterministic code. AI only proposes a reading; a human confirms anything uncertain.
          </p>
        </Section>

        <Section icon={<Lock className="h-5 w-5" />} title="Privacy by design (DPDP Act, 2023)">
          <ul className="list-disc space-y-1 pl-5">
            <li>Bill OCR runs in the browser; names, phone numbers, GSTIN, doctor and registration numbers are masked before any AI step.</li>
            <li>The prescription image can have its header band blacked out on the device before it is sent.</li>
            <li>The server stores nothing. Default deployment uses no third-party cloud AI at all.</li>
            <li>The FHIR record is pseudonymised; linking to ABHA requires the ABDM consent flow.</li>
          </ul>
        </Section>

        <Section icon={<Landmark className="h-5 w-5" />} title="Connecting to India's Digital Public Infrastructure">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>ABDM National Drug Registry</b> (launched June 2026) — replace the sample registry for canonical brand → salt → strength lookups.</li>
            <li><b>FHIR PrescriptionRecord</b> (NRCeS ABDM Implementation Guide) — the generated bundle follows its document structure, ready for ABHA PHR apps.</li>
            <li><b>BHASHINI</b> — a ready adapter for translation and text-to-speech in all 22 scheduled languages.</li>
            <li><b>Jan Aushadhi (PMBJP)</b> — product codes recognised on bills; equivalence proven salt-by-salt to build trust in generics.</li>
            <li><b>CDSCO / NPPA</b> — Schedule H/H1 flags and ceiling prices can be sourced from official datasets.</li>
          </ul>
          <p>
            Full step-by-step guide: <code>docs/GOVT_INTEGRATION_GUIDE.md</code> in the repository.
          </p>
        </Section>

        <Section icon={<ShieldAlert className="h-5 w-5" />} title="What this prototype does NOT prove yet">
          <ul className="list-disc space-y-1 pl-5">
            <li>Sample documents are synthetic and neat; real thermal bills and real handwriting are harder.</li>
            <li>In demo mode the prescription read is pre-computed. Real accuracy must be measured with a self-hosted model on consented, real-world data.</li>
            <li>{registryMeta.disclaimer}</li>
            <li>Pill drawings are illustrative, not verified product appearance.</li>
            <li>{APP.name} is not a medical device and does not replace a doctor or pharmacist.</li>
          </ul>
        </Section>

        <Section icon={<BookOpen className="h-5 w-5" />} title="Open source">
          <p>
            {APP.name} v{APP.version} · {APP.license} · Author: {APP.author} ({APP.email}) ·{" "}
            <a className="font-semibold text-brand-700 underline" href={APP.repo} target="_blank" rel="noreferrer">
              Source code &amp; documentation
            </a>
          </p>
          <p className="text-xs text-slate-500">
            Brand names are trademarks of their respective owners and are used only to identify medicines.
          </p>
        </Section>
      </div>
    </dialog>
  );
}
