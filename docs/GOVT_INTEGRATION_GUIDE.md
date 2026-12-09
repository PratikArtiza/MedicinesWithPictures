# Government & Digital Public Infrastructure Integration Guide

This guide is for officials, programme managers and technical teams in health departments, NHA / ABDM partners, state health missions, PMBI (Jan Aushadhi), hospitals and NIC. It explains **why DoseVeda is useful**, and **how to connect it, step by step, to India's national registries and platforms**.

> Status: DoseVeda is an open-source prototype (Apache-2.0). Everything below describes a migration path from the prototype's local sample data to authoritative national sources. Endpoint names and onboarding steps change over time; always check the current official documentation.

---

## 1. Social impact: who benefits and how

| Who | Problem today | What DoseVeda does |
|---|---|---|
| **Elderly patients on 4+ medicines** | Can't read the handwriting or remember which tablet goes with which meal | Shows a picture of each medicine with a morning / afternoon / night timeline, before or after food, and bedtime cues. Large text and read-aloud are built in. |
| **Rural and semi-urban families** | The prescription and the bill are the only instructions, often in English | Gives a guide in their own language (6 today; BHASHINI-ready for all 22 scheduled languages), printable or shareable on WhatsApp |
| **Non-English speakers and low-literacy patients** | Medical shorthand (`BD`, `TDS`, `SOS`, `AC`, `HS`) is unreadable | Turns shorthand into icons and plain sentences, and can read them aloud |
| **Patients switching to generics** | They worry the cheaper medicine is "not the same" | Proves salt-by-salt and strength-by-strength that the Jan Aushadhi generic matches the prescribed brand, and shows the saving |
| **Pharmacists** | Under time pressure, so short supply or mix-ups slip through | Flags quantity gaps (with "runs out on day 6"), strength mismatches, look-alike names and duplicate paracetamol |
| **The health system** | Paper records fade, and nothing is structured | Produces a structured FHIR record shaped for ABDM, which can be linked to the patient's ABHA with consent |

**Key insight:** the printed pharmacy bill is a *free, already-decoded copy* of the prescription. DoseVeda turns that bill into a safety check and a patient-education tool without needing doctors to change how they write. It also works with e-prescriptions as they spread.

---

## 2. Architecture at a glance

```
┌──────────── Patient / pharmacist device (browser) ────────────┐
│  Capture → on-device OCR (Tesseract.js) → DPDP PII redaction   │
│  → fuzzy match to Drug Registry → cross-check rules            │
│  → multilingual guide (print / WhatsApp / read-aloud)          │
└───────────────┬───────────────────────────────┬────────────────┘
                │ PII-free bill hints + (masked) │ FHIR Bundle (with consent)
                │ prescription image             ▼
     ┌──────────▼───────────┐          ┌───────────────────────┐
     │ DoseVeda server      │          │ ABDM: HIP / PHR / ABHA │
     │ (stateless)          │          └───────────────────────┘
     │ AI adapter → Ollama /│   lookups   ┌──────────────────────┐
     │ OpenAI-compatible on │────────────▶│ ABDM National Drug   │
     │ a sovereign GPU      │             │ Registry · CDCI ·    │
     └──────────────────────┘             │ SNOMED CT · NPPA ·   │
                                          │ CDSCO · PMBJP        │
                                          └──────────────────────┘
```

All integration seams are small TypeScript interfaces:

| Seam | File | Replace with |
|---|---|---|
| `DrugRegistry` | `lib/registry.ts` | ABDM National Drug Registry / CDCI |
| `PrescriptionReader` | `lib/ai-provider.ts` | Your sovereign vision model |
| `TranslationProvider` | `lib/translation/` | BHASHINI (adapter included) |
| `buildPrescriptionBundle` | `lib/fhir.ts` | Validated ABDM PrescriptionRecord + ABHA push |

---

## 3. Replacing the sample registry with national registries

### 3.1 ABDM National Drug Registry (primary source)

The Union Health Ministry launched the **National Drug Registry** under ABDM on **29 June 2026**, as a single authoritative source of medicine information. Public announcements describe it as follows:

- It covers more than **1.23 lakh branded medicines**, over **10,000 generics** and about **29,000 drug substances**.
- Medicines can be searched by **generic name, brand name, active ingredient or manufacturer**.
- It was built by **CDSCO** and **NRCeS (C-DAC Pune)**, uses standard coding (SNOMED CT), and is powered by **Common Drug Codes for India (CDCI)** and the **Drug Information Authoring Tool (DIAT)**.
- It is designed for integration with HMIS, e-prescription platforms and other ABDM-compliant applications, through an application and APIs.

**Steps**

1. **Register on the ABDM Sandbox** (`https://sandbox.abdm.gov.in`). Sandbox access is open on request. Use it to obtain credentials and API documentation for the Drug Registry.
2. **Implement the `DrugRegistry` interface** against the registry API. Keep the local JSON as an offline cache or fallback:

   ```ts
   // lib/registry-abdm.ts (sketch — adapt to the published API contract)
   import type { DrugRegistry } from "./registry";
   export function abdmRegistry(baseUrl: string, token: string): DrugRegistry {
     // 1. search by brand text from the bill (server-side, cached)
     // 2. map the response to DrugRecord: brand, manufacturer, components
     //    (ingredient, strength, unit, release), dosage form, pack size,
     //    registry code(s) and SNOMED CT concept ids
     // 3. keep `verified: true` only for records coming from the registry
   }
   ```

3. **Map codes into the FHIR output.** Add `medicationCodeableConcept.coding` entries (registry or CDCI code, SNOMED CT concept) in `lib/fhir.ts`. This is marked as a TODO there.
4. **Pass the sandbox exit process** before production. In order, this is:
   - functional testing
   - a security audit (WASA)
   - Health Tech Committee approval
   - production keys

### 3.2 Common Drug Codes for India (CDCI) and SNOMED CT

- NRCeS publishes **CDCI** as a flat-files package that can be used offline under its published terms. It is useful for **air-gapped deployments** (for example at a district hospital) to refresh the local registry nightly.
- NRCeS is India's SNOMED CT release centre. Use SNOMED CT India extension concepts for medicines, routes and dose forms instead of free text.

### 3.3 CDSCO and NPPA (regulatory flags and price transparency)

- **Schedule H / H1 / X flags:** source these from CDSCO notifications (or the Drug Registry once it exposes them) to replace the draft `schedule` field. The guide already shows a "prescription-only" notice when the flag is set.
- **NPPA ceiling prices (DPCO):** add `ceilingPriceInr` per formulation so the cross-check can warn when a billed rate is above the notified ceiling. This fits as a new rule in `lib/crosscheck.ts`.

### 3.4 Jan Aushadhi (PMBJP / PMBI)

- DoseVeda already recognises **Jan Aushadhi drug codes printed on bills** (for example `[212]` = Pantoprazole Gastro Resistant Tablets IP 40 mg) and proves equivalence with the prescribed brand.
- **To scale:** import the full PMBJP product list (2,110 medicines as of 31 Dec 2025, with codes, names, unit sizes and MRPs) into the registry as `isJanAushadhi: true` records. Then **"A cheaper Jan Aushadhi generic exists (code …)"** appears automatically for every eligible branded medicine.
- **Kendra billing software** could print a QR code with the structured bill (codes, batch, expiry, quantity). DoseVeda can read that directly with no OCR at all.

### 3.5 Proposal: standard pill visual descriptors

The guide's pill drawings are *illustrative* because no open, verified source of tablet appearance exists in India. A small, standard descriptor published with each registry record would make medicine identification safer nationwide:

```json
{
  "shape": "round | oval | oblong | capsule | other",
  "colorPrimary": "#FFFFFF",
  "colorSecondary": null,
  "scoreLine": true,
  "imprint": "DOLO 650",
  "coating": "film | enteric | sugar | none",
  "lengthMm": 17.5,
  "photoUrl": "https://… (licensed for public reuse)"
}
```

- **PMBI** could publish this for all Jan Aushadhi products.
- **Manufacturers** could submit it through DIAT when registering a brand.
- DoseVeda already renders these fields (`components/pill-visual.tsx`) and shows a licensed photo when one is available (`public/pill-photos/`).

---

## 4. FHIR and ABHA (Personal Health Record) integration

DoseVeda produces an **HL7 FHIR R4 document Bundle** shaped after the **ABDM PrescriptionRecord** profile in the NRCeS *FHIR Implementation Guide for ABDM*:

- `Bundle.type = document`, with the profile set to `DocumentBundle` and a confidentiality label.
- The **first entry** is a `Composition` (profile `PrescriptionRecord`, type SNOMED CT `440545006` "Prescription record").
- It then contains `Patient`, `Practitioner` and one `MedicationRequest` per medicine:
  - `dosageInstruction.timing.repeat.when` uses HL7 event codes (`ACM`, `PCM`, `PCD`, `PCV`, `HS`, `MORN`, …).
  - SOS doses use `asNeededBoolean` and `maxDosePerPeriod`.
  - Duration uses `boundsDuration`.
  - The course quantity goes in `dispenseRequest`.
  - Dispensing facts and any substitution are recorded in `note`.

**To go live:**

1. **Validate** the bundle with the HL7 FHIR validator against the published ABDM IG package. Fix cardinality or terminology issues, for example by adding `Encounter` or `Organization` where required.
2. **Code the medicines** from the Drug Registry or SNOMED CT (see 3.1).
3. **Decide the actor:**
   - A **hospital or pharmacy** acts as a **HIP** and links the record as a care context to the patient's ABHA, using ABDM's consent-based flow.
   - A **patient-facing app** acts as a **PHR app** and stores the record in the patient's locker.
4. **Never** put real identifiers into the bundle without consent. The prototype pseudonymises the patient and practitioner by default.

---

## 5. Multilingual and accessibility (BHASHINI-ready)

**Today:**
- Patient-facing strings (`lib/i18n.ts`) and per-salt texts (`data/indian_drugs.json`) exist in **English, Hindi, Bengali, Tamil, Telugu and Marathi**.
- The dose timeline is built from **structured data plus short translated phrases** (for example `सुबह – दोपहर – रात`, `खाने के बाद`, `सोते समय`), never from free-text machine translation. This keeps the critical instructions deterministic.
- A three-step **text-size** control and **read-aloud** (device voices) are built in.

**BHASHINI adapter** (`lib/translation/bhashini.ts`) implements the documented ULCA flow:

1. **Pipeline config call:** `POST https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline` with the `userID` and `ulcaApiKey` headers. It returns a `serviceId` and the inference endpoint (`callbackUrl`) and key.
2. **Pipeline compute call:** `POST callbackUrl` with the inference key header, for `translation` or `tts`. TTS returns base64 audio.

**To enable it:**

1. Register on the BHASHINI onboarding portal and obtain a user ID, ULCA API key and pipeline ID.
2. Set `BHASHINI_USER_ID`, `BHASHINI_ULCA_API_KEY` and `BHASHINI_PIPELINE_ID`.
3. Add a small API route that calls `new BhashiniProvider({...}).translate()` or `.speak()`. Keep keys server-side.
4. **Governance:**
   - Machine-translate new languages offline.
   - Have the output reviewed by native speakers and pharmacists.
   - Commit the reviewed text to the dictionary.

   Use live translation only for non-critical text. TTS is safe to use live because it reads already-reviewed text.

---

## 6. Privacy and compliance checklist (DPDP Act, 2023)

- [x] Data minimisation: the bill is read on-device, and PII is masked before any AI step. The prescription header band can be masked on-device.
- [x] No storage: the API is stateless and logs nothing.
- [x] Sovereign AI: self-hosted models only. No third-party cloud AI is used or required.
- [x] Pseudonymised FHIR output.
- [ ] **For production:** a consent notice in the patient's language, a purpose limitation statement, a data protection officer contact, a security audit (WASA) and an incident response plan.
- [ ] **Regulatory:** assess whether a deployed version (especially with AI reading prescriptions) falls under medical-device software rules with CDSCO, and engage early.

---

## 7. Suggested pilot path

| Phase | Scope | Exit criteria |
|---|---|---|
| **0 — Demo** (now) | Sample cases, offline | Stakeholder walkthroughs |
| **1 — Pharmacist-assisted** | 5–10 Jan Aushadhi Kendras or hospital pharmacies, **without AI** (bill + manual dose confirmation) | Pharmacist time per patient; error catches per 100 bills; patient comprehension survey |
| **2 — Sovereign AI** | Add a self-hosted vision model on a state or NIC GPU; consented, de-identified evaluation set of real prescriptions | Field-level accuracy (brand, dose, duration) with confidence calibration; zero silent errors on red-flag items |
| **3 — DPI integration** | ABDM Drug Registry, validated FHIR, ABHA linking, BHASHINI languages | Sandbox exit; HTC approval; clinical governance sign-off |
| **4 — Scale** | State-wide Kendras and OPD pharmacies | Outcome metrics: adherence, adverse-event reports, generic uptake |

---

## 8. Contact

**Pratik Renu** · pratikrenu@gmail.com · <https://github.com/PratikArtiza/MedicinesWithPictures>
