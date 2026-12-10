# DoseVeda — know your medicines, every dose, in your language

## The problem: the right medicine, taken the wrong way

A patient leaves the clinic with two pieces of paper:
- a handwritten prescription full of shorthand like `1-0-1`, `BD`, `TDS`, `SOS`, `AC` and `HS`
- a pharmacy bill listing brand names that often don't match what the doctor wrote

At home, an elderly parent or a tired family member has to work out which tablet is which, when to take it, before or after food, and for how many days. Often they do this without being able to read English. Mistakes here are silent: a missed dose, a double dose, a blood-pressure tablet taken twice or an antibiotic strip that runs out on day 6 of a 7-day course. Nobody notices until the patient gets worse.

This is not a rare edge case:

- **More than a third of patients don't understand their prescription.** In a 2025 study of 380 outpatients and caregivers at a public hospital in Kolkata, **36.8%** had poor overall comprehension of their handwritten prescription. Only **40%** properly understood *how often* to take each medicine.<sup>[1](#references)</sup>
- **Most patients can't read the prescription's language.** At a Delhi teaching hospital, **75%** of 500 outpatients could not read English, the language most prescriptions are written in.<sup>[2](#references)</sup>
- **Many prescriptions can't be read by anyone.** Hospital audits in India have found **11–18%** of prescriptions illegible.<sup>[3](#references),[4](#references)</sup> In 2025 the Punjab & Haryana High Court ruled that a **legible prescription is a fundamental right** under Article 21. It ordered doctors to write in capital letters until prescriptions are digital.<sup>[5](#references)</sup> A 2016 Medical Council of India order already required this, yet illegible prescriptions remain common.<sup>[6](#references)</sup>
- **The elderly are among the most exposed.** WHO reports that **half of all preventable harm in medical care is medication-related**, and a quarter of that harm is severe or life-threatening. Older people taking several medicines are among the most at risk.<sup>[7](#references)</sup> India had about **104 million** people over 60 in the 2011 Census, projected to reach **173 million** by 2026.<sup>[8](#references)</sup>
- **It is expensive.** WHO estimates that medication errors cost **US$42 billion a year** worldwide, almost 1% of all health spending.<sup>[9](#references)</sup>

The doctor is busy, the pharmacist has a queue, and the patient goes home alone with paper they cannot read.

## What DoseVeda is

**DoseVeda** is an open-source tool that turns the **prescription and the pharmacy bill** (a photo or a PDF of each) into a **simple, printable medicine sheet** for the patient. Both are needed: the prescription says *how* to take each medicine, and the bill says exactly *which* medicines were given. For each medicine, the sheet shows:
- a drawing of the tablet, and of the **back of its strip** with the batch number and expiry taken from the bill, so the patient can match it with the strip in their hand. A syrup gets its **bottle label and a measuring cup filled to the dose**.
- when to take it: morning, afternoon or night, before or after food, and for how many days, for example "1 tablet" or "5 ml"
- one or two plain lines on what it is for, plus the key caution

The sheet can be **downloaded as a PDF** in English, हिंदी, বাংলা, தமிழ், తెలుగు or मराठी. It is similar to the medicine information sheet (薬剤情報提供書) that pharmacies in Japan commonly hand out.

The intended user is a **pharmacist at the counter**, or a family member at home:
1. Add the prescription and the bill, as photos or PDFs.
2. Check anything highlighted, such as a short-billed antibiotic course, a strength mismatch or a look-alike brand.
3. Optionally, take a photo of the actual strip; it replaces the drawing on the sheet.
4. Print or download the sheet and hand it to the patient.

**▶ Live demo (runs in your browser, no AI, synthetic data): <https://pratikartiza.github.io/MedicinesWithPictures/>**

[![34-second walkthrough of the live demo: load sample case 1, catch the Augmentin shortfall (10 tablets billed for a 14-tablet course), switch the sheet to Hindi and back to English, see the cough syrup in ml, the Jan Aushadhi savings, and the downloaded PDF](docs/demo.gif)](https://pratikartiza.github.io/MedicinesWithPictures/)

<sub>34-second walkthrough of the live demo, with synthetic data. Click it to open the demo.</sub>

> ⚠️ **Prototype, not a medical device.** The sample data is synthetic, and the drug information is an unverified draft that a pharmacist needs to review. DoseVeda helps people follow their doctor's advice; it never replaces it.

| 1 · Upload prescription + bill | 2 · Pharmacist check + sheet preview |
|---|---|
| ![Upload](docs/screenshots/1-home.png) | ![Pharmacist check](docs/screenshots/2-pharmacist-check.png) |

| 3 · Downloaded PDF (हिंदी) | Jan Aushadhi generics, with savings | On a phone |
|---|---|---|
| ![PDF in Hindi](docs/screenshots/3-pdf-hindi.png) | ![PDF Jan Aushadhi](docs/screenshots/4-pdf-janaushadhi.png) | ![Mobile](docs/screenshots/5-mobile.png) |

**Cough syrup:** the dose is shown in ml, with the bottle label and a measuring cup filled to 5 ml.

![Cough syrup on the sheet](docs/screenshots/6-syrup.png)

---

## Why this approach works

- **The bill is already decoded.** A pharmacy GST bill is *printed*. It shows the exact brand, strength, batch and quantity, because the pharmacist has already read the prescription. DoseVeda uses that bill as a **grounding hint** for reading the handwriting.
- **Safety gaps are caught at the counter.** Examples include an antibiotic course billed short (14 tablets needed, 10 sold), a strength mismatch, a look-alike brand name, or a thyroid tablet taken together with calcium.
- **Pictures and the patient's own language.** The sheet doesn't rely on reading English or decoding shorthand: each dose is a picture plus a time-of-day strip.
- **Trust in generics.** For Jan Aushadhi (PMBJP) substitutions, DoseVeda shows, salt by salt, that the generic has the same ingredients at the same strength as the prescribed brand. It also shows the saving.
- **Thermal receipts fade.** The structured record, and an ABDM-style FHIR document, outlive the paper.

## How it works

```mermaid
flowchart LR
  A[Upload<br/>prescription + bill<br/>photo or PDF] --> B[Bill read on the device<br/>OCR · registry match]
  B --> C[Pharmacist check<br/>AI or manual dose · safety rules · one-tap confirm]
  C --> D[Medicine sheet<br/>tablet + strip-back pictures · doses · brief info · 6 languages<br/>Download PDF / Print]
```

1. **Upload.** Add the prescription and the pharmacy bill, each as a photo or a PDF, or load one of 3 built-in sample cases. Both are required. PDFs are converted on the device (pdf.js); nothing is uploaded.
2. **Read the bill.** A PDF e-bill's own text is used directly, with no OCR errors. For a photo, OCR runs in the browser (Tesseract.js). Fuzzy matching corrects thermal-print noise (`AUGMNTN` → Augmentin, `D0LO` → Dolo), joins item names that wrap onto two lines, and matches Jan Aushadhi codes like `[212]`, even when OCR garbles a digit.
3. **Pharmacist check.** The handwritten prescription is read by a **self-hosted** vision model, grounded by the bill. With no AI configured, the pharmacist sets each dose from simple menus while viewing the prescription. Deterministic rules then flag:
   - quantity gaps ("you will run out on day 6")
   - strength mismatches
   - generic equivalence
   - look-alike names
   - low-confidence reads
   - thyroid–calcium spacing and duplicate paracetamol

   Anything amber or red needs a tick before the sheet can be downloaded. Medicines can be added or removed, and a **photo of the actual strip** can be attached to each one. For syrups, the pharmacist enters the ml per dose, and the quantity check counts bottles (e.g. 5 ml × 3 a day × 5 days = 75 ml, so one 100 ml bottle is enough).
4. **Medicine sheet.** For each medicine the sheet shows:
   - a drawing of the tablet or capsule, plus the back of the strip with the batch and expiry from the bill (or, for a syrup, the bottle label and a measuring cup filled to the dose). The pharmacist's photo of the real strip replaces the drawing.
   - name and composition
   - a morning / afternoon / night dose strip with food and bedtime cues, and the duration
   - one line on what it is for plus the key caution
   - a Schedule H notice and the generic or Jan Aushadhi note

   **Download PDF** produces a real A4 file with Indian scripts rendered correctly, and **Print** uses the browser. An **ABDM-style HL7 FHIR R4 PrescriptionRecord** can be downloaded from "Technical details".

### Works without AI and gets better with self-hosted AI

|  | Without AI (default) | With self-hosted AI |
|---|---|---|
| Bill | On-device OCR + fuzzy match + rules | Same |
| Prescription | Pharmacist or patient chooses the dose from simple menus | Vision model (e.g. Qwen2.5-VL, Gemma 3) reads the handwriting, grounded by the bill; optional second model cross-checks |
| Running cost | **₹0**, runs on any phone or PC | **₹0 per scan**, needs a GPU server (state data centre, hospital, NIC) |
| Data residency | Nothing leaves the device except PII-free hints | Stays on *your* server |

Safety logic never depends on AI. AI only *proposes* a reading, and a human confirms anything uncertain. **No third-party cloud AI is used or required.**

## Sample cases (instant, offline)

| Case | What it demonstrates |
|---|---|
| **1 · Acute care & safety mismatch** | Augmentin 625 Duo `1-0-1 × 7 days` needs 14 tablets but only 10 were billed, so the course runs out on day 6 (red alert). Also shows an SOS Dolo 650, a bedtime Montair-LC with low-confidence handwriting, extra Pan-D, and **Ascoril LS cough syrup** `5 ml TDS × 5 days` (75 ml, so one 100 ml bottle is enough). |
| **2 · Chronic diabetes & cardiac care** | Telma 40, Glycomet-GP 1 (before food, smudged strength digit), Atorva 10 (bedtime), Ecosprin 75 (after lunch, 28 billed for a 30-day month). |
| **3 · Jan Aushadhi generic equivalence** | Pantocid / Amlokind / Thyronorm / Shelcal filled with PMBJP generics (codes 212, 264, 1221, 220). Shows salt-by-salt equivalence, the saving (illustrative prices) and the thyroid–calcium 4-hour gap. |

| Sample prescription (synthetic) | Sample bill (synthetic) |
|---|---|
| ![Sample prescription](public/samples/case1-rx.jpg) | ![Sample bill](public/samples/case1-bill.jpg) |

The bills and prescriptions are **generated by a script** (`npm run generate:samples`) to look like phone photos of real paper. The prescription has ballpoint handwriting on a printed pad, and the bill is a torn, folded thermal receipt. Pharmacy, doctor and patient are fictional, and every image carries a "SPECIMEN" stamp and a faint "SYNTHETIC SAMPLE" watermark. Real prescriptions from the internet are deliberately **not** used, because they contain real people's health data and belong to their owners. Real Indian brand names are used only to identify the medicines.

Tested with real Tesseract OCR: all 13 medicines on the three sample bill photos are recognised with the correct quantities. The same bills as text PDFs are read exactly, with no OCR (see `tests/pdf.test.ts`).

## Quick start

Requirements: **Node.js 20.9+** (22 LTS recommended).

```bash
git clone https://github.com/PratikArtiza/MedicinesWithPictures.git
cd MedicinesWithPictures
npm install
cp .env.example .env.local   # optional — defaults work without it
npm run dev                  # http://localhost:3000
```

Add a prescription and a bill (photo or PDF), or load a sample case. You don't need any API key.

Other commands:

```bash
npm test                  # unit & integration tests (engine, OCR parsing, AI adapters, FHIR, i18n, BHASHINI)
npm run typecheck         # TypeScript
npm run lint              # ESLint
npm run build && npm start   # production build
npm run generate:samples  # regenerate the synthetic bill/prescription images
npm run photos:index      # index your own medicine photos (see public/pill-photos/README.md)
```

## Turning on self-hosted AI

```bash
# 1. Run a vision model locally (needs ~8 GB VRAM for 7B; CPU works but is slow)
ollama pull qwen2.5vl:7b
# 2. Point DoseVeda at it
echo "AI_PROVIDER=ollama" >> .env.local
echo "OLLAMA_MODEL=qwen2.5vl:7b" >> .env.local
npm run dev
```

You can also use any **OpenAI-compatible** server you host (vLLM, LM Studio, llama.cpp, an IndiaAI / NIC GPU cluster) with `AI_PROVIDER=openai-compatible`. Set `AI_CROSSCHECK_MODEL` to run a second model: wherever the two readers disagree, confidence drops and the item needs human confirmation. Full guide: [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

## Privacy (DPDP Act, 2023)

- Bill OCR and PII redaction run **in the browser**.
- The prescription image can have its header band (letterhead and patient line) **blacked out on the device** before it is sent to your AI server.
- The server is stateless: nothing is stored or logged.
- The FHIR record is pseudonymised. Linking to ABHA requires the ABDM consent flow.
- WhatsApp sharing includes only medicine names and timings.

## Project structure

```
app/                      Next.js App Router (UI + API routes)
  api/read-prescription   POST — grounded prescription read (mock / Ollama / OpenAI-compatible)
  api/ai-status           GET  — which reader is configured (no secrets)
components/               UI: upload screen, pharmacist check panel, printable medicine sheet, PillVisual (rendered SVG), About modal
config/app.ts             Product name, author, version — rename the product here
data/indian_drugs.json    Sample registry: 24 medicines, 18 salts, 6-language patient text (DRAFT)
data/sample_cases.json    3 clinical sample cases (source of truth for images + demo reads)
lib/
  bill-parser.ts          Thermal GST bill → structured lines
  fuzzy.ts                OCR-tolerant brand matching with strength-mismatch penalty
  dosage.ts               Indian shorthand (1-0-1, BD, TDS, SOS, AC/PC, HS, ×7 days) → schedule
  crosscheck.ts           Pairing, quantity, equivalence, look-alike, interaction rules
  redaction.ts            DPDP-minded PII masking
  fhir.ts                 HL7 FHIR R4 PrescriptionRecord document bundle (ABDM IG shape)
  ai-provider.ts          Pluggable readers + two-reader merge + safe fallback
  ai/                     Grounded prompt, strict zod schema for model output
  client/pdf.ts           A4 PDF export (browser-rendered, Indian scripts shaped correctly)
  translation/            Translation/TTS seam + BHASHINI (ULCA) adapter
  i18n.ts                 Patient-facing strings in 6 languages (DRAFT)
scripts/                  Sample image generator, photo indexer
tests/                    Vitest suites
docs/                     Government integration, deployment, data & safety
```

## Documentation

- [docs/GOVT_INTEGRATION_GUIDE.md](docs/GOVT_INTEGRATION_GUIDE.md): social impact, connecting to the ABDM Drug Registry, SNOMED CT / CDCI, FHIR and ABHA, BHASHINI, CDSCO / NPPA, Jan Aushadhi, and a pilot roadmap.
- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md): local, Vercel / Render, Docker, sovereign on-premise with Ollama, and offline Tesseract.
- [docs/DATA_AND_SAFETY.md](docs/DATA_AND_SAFETY.md): what is verified and what is not, the review workflow, how to add medicines and translations, and known limitations.

## What this prototype does **not** prove yet

- Sample documents are clean and synthetic. Real thermal bills fade, and real handwriting is much harder.
- In demo mode the prescription read is **pre-computed**. Real-world accuracy must be measured with a self-hosted model on consented, de-identified data, with clinical oversight.
- Drug data, pill appearance, Schedule status, prices and translations are **drafts** that need pharmacist and language review. Pill drawings are illustrative.
- The FHIR output follows the ABDM PrescriptionRecord structure but is not yet validated with the official validator, and medicine codes are text-only.

## Contributing

Issues and pull requests are welcome, especially:
- pharmacist review of `data/indian_drugs.json`
- native-speaker review of the translations
- real-world (consented, de-identified) evaluation sets
- the ABDM Drug Registry adapter

See [docs/DATA_AND_SAFETY.md](docs/DATA_AND_SAFETY.md) before changing any patient-facing text.

## References

1. Das D, Kotal S, Chatterjee S. *How well do patients understand medication information written in prescriptions? A study from Eastern India.* Indian J Pharmacol 2025;57:83-9. [doi:10.4103/ijp.ijp_359_24](https://doi.org/10.4103/ijp.ijp_359_24) · [summary](https://medicaldialogues.in/medicine/news/handwritten-prescriptions-pose-barrier-to-patient-understanding-indian-study-finds-150068)
2. Roy V, Tayal V, Kansal A. *Patients' knowledge of prescribed medications and factors affecting it in a tertiary care, public, teaching hospital in New Delhi.* MAMC J Med Sci 2020;6(3):204-10. [doi:10.4103/mamcjms.mamcjms_45_20](https://doi.org/10.4103/mamcjms.mamcjms_45_20)
3. Prescription-writing audit at a rural tertiary hospital in Western Maharashtra: 17.6% of 500 prescriptions illegible. [PMC3562966](https://pmc.ncbi.nlm.nih.gov/articles/PMC3562966)
4. Sharma M et al. *Study on prescription audit from a rural tertiary care hospital in North India.* J Pure Appl Microbiol 2021: 23 of 200 prescriptions illegible. [DOAJ](https://doaj.org/article/407fc2dd490d488994425f5361cee723)
5. Punjab & Haryana High Court, August 2025: legible prescription is part of the right to health under Article 21. [LiveLaw](https://www.livelaw.in/high-court/punjab-and-haryana-high-court/punjab-haryana-high-court-directs-doctors-to-write-in-capitals-till-digitalisation-is-adopted-right-to-legible-medical-prescription-is-fundamental-right-302444) · [Bar & Bench](https://www.barandbench.com/news/doctors-handwriting-ph-high-court-declares-patients-have-fundamental-right-to-legible-medical-prescriptions)
6. *Indian court orders doctors to fix handwriting*, The Standard, 2025 (on the 2016 MCI order and current practice). [link](https://www.thestandard.com.hk/world/article/313066/Indian-court-orders-doctors-to-fix-handwriting)
7. WHO, *WHO calls for urgent action by countries for achieving Medication Without Harm*, 16 Sep 2022. [link](https://who.int/news/item/16-09-2022-who-calls-for-urgent-action-by-countries-for-achieving-medication-without-harm)
8. *Polypharmacy in the elderly: issues and challenges* (India). [PMC8653485](https://pmc.ncbi.nlm.nih.gov/articles/PMC8653485)
9. WHO, *WHO launches global effort to halve medication-related errors in 5 years*, 29 Mar 2017. [link](https://www.who.int/news-room/detail/29-03-2017-who-launches-global-effort-to-halve-medication-related-errors-in-5-years)

## License & author

Apache License 2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE)).
Created by **Pratik Renu** · pratikrenu@gmail.com

Brand names are trademarks of their respective owners and are used only to identify medicines.
