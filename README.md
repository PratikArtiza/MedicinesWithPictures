# DoseVeda — know your medicines, every dose, in your language

**DoseVeda** is an open-source prototype that turns a **photo of a doctor's prescription and the pharmacy bill** into a **simple, printable medicine sheet**. The sheet shows a picture of each medicine, when to take it (morning / afternoon / night, before or after food, for how many days) and one or two plain lines about what it is for. It can be **downloaded as a PDF** in English, हिंदी, বাংলা, தமிழ், తెలుగు or मराठी.

The intended user is a **pharmacist at the counter** (or a family member at home). Upload the two photos, check anything highlighted, attach a photo of the actual strip if you like, then print or download the sheet and hand it to the patient.

**▶ Live demo (runs in your browser, no AI, synthetic data): <https://pratikartiza.github.io/MedicinesWithPictures/>**

> ⚠️ **Prototype — not a medical device.** The sample data is synthetic, and drug information is an unverified draft that needs review by a pharmacist. DoseVeda helps people follow their doctor's advice; it never replaces it.

| 1 · Upload prescription + bill | 2 · Pharmacist check + sheet preview |
|---|---|
| ![Upload](docs/screenshots/1-home.png) | ![Pharmacist check](docs/screenshots/2-pharmacist-check.png) |

| 3 · Downloaded PDF (हिंदी) | Jan Aushadhi generics, with savings | On a phone |
|---|---|---|
| ![PDF in Hindi](docs/screenshots/3-pdf-hindi.png) | ![PDF Jan Aushadhi](docs/screenshots/4-pdf-janaushadhi.png) | ![Mobile](docs/screenshots/5-mobile.png) |

---

## Why this matters

- **Handwriting is the weak link.** Millions of Indian patients get handwritten prescriptions full of shorthand (`1-0-1`, `BD`, `TDS`, `SOS`, `AC`, `PC`, `HS`). This leads to missed doses, double doses and confusion, especially for elderly patients, people with low literacy and people who don't read English.
- **The bill is already decoded.** A pharmacy GST bill is *printed*. It shows the exact brand, strength, batch and quantity, because the pharmacist has already read the prescription. DoseVeda uses that bill as a **grounding hint**.
- **Safety gaps are caught at the counter.** Examples: an antibiotic course billed short (14 tablets needed, 10 sold), a strength mismatch, a look-alike brand name, or a thyroid tablet taken together with calcium.
- **Trust in generics.** For Jan Aushadhi (PMBJP) substitutions, DoseVeda shows salt by salt that the generic contains the same ingredients at the same strength as the prescribed brand, and shows the saving.
- **Thermal receipts fade.** The structured record (and an ABDM-style FHIR document) outlives the paper.

## How it works

```mermaid
flowchart LR
  A[Upload<br/>prescription + bill photos] --> B[Bill read on the device<br/>OCR · registry match]
  B --> C[Pharmacist check<br/>AI or manual dose · safety rules · one-tap confirm]
  C --> D[Medicine sheet<br/>pictures · doses · brief info · 6 languages<br/>Download PDF / Print]
```

1. **Upload.** Add a photo of the prescription and of the pharmacy bill, or pick one of 3 built-in sample cases.
2. **Read the bill.** OCR runs in the browser (Tesseract.js). Fuzzy matching corrects thermal-print noise (`AUGMNTN` → Augmentin, `D0LO` → Dolo), joins item names that wrap onto two lines, and matches Jan Aushadhi codes like `[212]`, even when OCR garbles a digit.
3. **Pharmacist check.** The handwritten prescription is read by a **self-hosted** vision model, grounded by the bill. With no AI configured, the pharmacist sets each dose from simple menus while viewing the prescription. Deterministic rules then flag:
   - quantity gaps ("you will run out on day 6")
   - strength mismatches
   - generic equivalence
   - look-alike names
   - low-confidence reads
   - thyroid–calcium spacing and duplicate paracetamol

   Anything amber or red needs a tick before the sheet can be downloaded. Medicines can be added or removed, and a **photo of the actual strip** can be attached to each one.
4. **Medicine sheet.** For each medicine the sheet shows:
   - a picture (the pharmacist's photo, or a rendered illustrative drawing)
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
| **1 · Acute care & safety mismatch** | Augmentin 625 Duo `1-0-1 × 7 days` needs 14 tablets but only 10 were billed, so the course runs out on day 6 (red alert). Also shows an SOS Dolo 650, a bedtime Montair-LC with low-confidence handwriting, and extra Pan-D. |
| **2 · Chronic diabetes & cardiac care** | Telma 40, Glycomet-GP 1 (before food, smudged strength digit), Atorva 10 (bedtime), Ecosprin 75 (after lunch, 28 billed for a 30-day month). |
| **3 · Jan Aushadhi generic equivalence** | Pantocid / Amlokind / Thyronorm / Shelcal filled with PMBJP generics (codes 212, 264, 1221, 220). Shows salt-by-salt equivalence, the saving (illustrative prices) and the thyroid–calcium 4-hour gap. |

| Sample prescription (synthetic) | Sample bill (synthetic) |
|---|---|
| ![Sample prescription](public/samples/case1-rx.jpg) | ![Sample bill](public/samples/case1-bill.jpg) |

The bills and prescriptions are **generated by a script** (`npm run generate:samples`) to look like phone photos of real paper. The prescription has ballpoint handwriting on a printed pad, and the bill is a torn, folded thermal receipt. Pharmacy, doctor and patient are fictional, and every image carries a "SPECIMEN" stamp and a faint "SYNTHETIC SAMPLE" watermark. Real prescriptions from the internet are deliberately **not** used, because they contain real people's health data and belong to their owners. Real Indian brand names are used only to identify the medicines.

Tested with real Tesseract OCR: all 12 medicines on the three sample bill photos are recognised with the correct quantities.

## Quick start

Requirements: **Node.js 20.9+** (22 LTS recommended).

```bash
git clone https://github.com/PratikArtiza/MedicinesWithPictures.git
cd MedicinesWithPictures
npm install
cp .env.example .env.local   # optional — defaults work without it
npm run dev                  # http://localhost:3000
```

Upload a prescription and bill photo, or pick a sample case. You don't need any API key.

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

## License & author

Apache License 2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE)).
Created by **Pratik Renu** · pratikrenu@gmail.com

Brand names are trademarks of their respective owners and are used only to identify medicines.
