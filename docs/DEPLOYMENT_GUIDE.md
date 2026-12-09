# Deployment Guide

DoseVeda is a single Next.js application. It can run anywhere:

- a laptop
- a free cloud demo host
- a Docker host
- a fully offline, on-premise server inside an Indian data centre, together with a self-hosted vision model

| Scenario | AI | Internet needed | Typical use |
|---|---|---|---|
| Local development | none (mock) | only for `npm install` | Developers, demos |
| Cloud demo (Vercel / Render) | none (mock) | yes | Sharing a link with officials |
| Docker | none or Ollama | for the image pull | Hospital IT, NIC |
| Sovereign on-premise (Docker Compose + Ollama) | self-hosted VLM | no (after setup) | State health missions, AIIMS / government OPDs, Jan Aushadhi Kendras |

---

## 1. Local development

```bash
git clone https://github.com/PratikArtiza/MedicinesWithPictures.git
cd MedicinesWithPictures
npm install
cp .env.example .env.local     # optional
npm run dev                    # http://localhost:3000
```

Checks:

```bash
npm test            # unit + integration tests
npm run typecheck
npm run lint
npm run build
```

Production build without Docker:

```bash
npm run build
npm start          # http://localhost:3000
```

---

## 2. Zero-cost cloud demo

The default configuration (`AI_PROVIDER=mock`) needs no secrets, GPU or database, so it deploys as-is.

### GitHub Pages (static demo — easiest link to share)

The workflow `.github/workflows/pages.yml` publishes a **static, AI-free build**, in which the sample cases and manual dose entry run entirely in the visitor's browser, to:

`https://<owner>.github.io/<repo>/` — for this repository: <https://pratikartiza.github.io/MedicinesWithPictures/>

One-time setup:

1. Open the repository's **Settings → Pages → Build and deployment**, and set **Source** to **GitHub Actions**.
2. Go to **Actions → "Deploy demo to GitHub Pages" → Run workflow**, or push to `main`.
3. After about 2 minutes, the link above is live. Every later push to `main` redeploys it.

Limits: GitHub Pages hosts static files only, so the API routes are removed in this build. That means no AI reader: uploaded prescriptions use manual dose entry. For the AI-capable app, use Vercel, Render, Docker or the on-premise setup below.

Build the same thing locally:

```bash
rm -rf app/api   # in a scratch copy — static hosting cannot run API routes
NEXT_OUTPUT=export NEXT_PUBLIC_STATIC_DEMO=true NEXT_PUBLIC_BASE_PATH=/MedicinesWithPictures npm run build
# output in ./out
```

### Vercel

1. Push the repository to GitHub (already done), then go to **vercel.com → Add New → Project → Import** `MedicinesWithPictures`.
2. Framework preset: **Next.js**. You don't need to change any settings or environment variables.
3. Click **Deploy** and share the `*.vercel.app` URL.

> On Vercel, keep `AI_PROVIDER=mock`, or point `openai-compatible` at **your own** secured GPU endpoint. Don't send real patient data to any service you don't control.

### Render

1. **New → Web Service →** connect the repository.
2. Runtime **Node**. Build command: `npm ci && npm run build`. Start command: `npm start`.
3. Instance type: Free (it sleeps when idle) or Starter.

Alternatively, choose **Docker** as the runtime and Render will use the included `Dockerfile`.

---

## 3. Docker

```bash
docker build -t doseveda .
docker run -p 3000:3000 doseveda
```

The image uses Next.js **standalone** output (the Dockerfile sets `NEXT_OUTPUT=standalone`), runs as the non-root `node` user, and needs no volumes.

To connect it to an existing Ollama / GPU host:

```bash
docker run -p 3000:3000 \
  -e AI_PROVIDER=ollama \
  -e OLLAMA_BASE_URL=http://10.0.0.20:11434 \
  -e OLLAMA_MODEL=qwen2.5vl:7b \
  doseveda
```

---

## 4. Sovereign on-premise stack (Docker Compose + Ollama)

This runs the whole stack — web app and vision model — inside your own network. No external API is called.

```bash
# Demo only (no AI):
docker compose up --build -d

# With self-hosted AI:
AI_PROVIDER=ollama OLLAMA_MODEL=qwen2.5vl:7b docker compose --profile ai up --build -d
# The one-shot "ollama-pull" container downloads the model on first start.
```

**GPU:**
1. Install the NVIDIA driver and the NVIDIA Container Toolkit.
2. Uncomment the `deploy.resources` block in `docker-compose.yml`.

Rough guidance:

| Model | VRAM | Notes |
|---|---|---|
| `qwen2.5vl:7b` | ~8–12 GB | Good default; reads printed + clear handwriting |
| `gemma3:12b` | ~12–16 GB | Alternative family for a second opinion |
| `qwen2.5vl:32b` / `gemma3:27b` | 24–48 GB | Higher accuracy for messy handwriting |

**Two-reader cross-check:** set `AI_CROSSCHECK_MODEL=gemma3:12b` (for example). Both models read each prescription, and any disagreement forces human confirmation.

**Air-gapped / NIC MeghRaj environments:**

1. **Images.** Build the images on a connected machine, then `docker save doseveda ollama/ollama | gzip > doseveda-stack.tgz`. Copy the file across and run `docker load`.
2. **Models.** Copy the Ollama volume (`/root/.ollama`) from a connected machine after pulling the models.
3. **OCR assets** (see §5).
4. **Registry updates.** Refresh `data/indian_drugs.json` from the CDCI flat-file package or the ABDM Drug Registry on a schedule (see the Government Integration Guide).

### OpenAI-compatible servers (vLLM, LM Studio, llama.cpp)

Example with vLLM on a GPU server:

```bash
vllm serve Qwen/Qwen2.5-VL-7B-Instruct --port 8000 --max-model-len 8192
```

```env
AI_PROVIDER=openai-compatible
OPENAI_COMPAT_BASE_URL=http://gpu-server:8000/v1
OPENAI_COMPAT_MODEL=Qwen/Qwen2.5-VL-7B-Instruct
```

---

## 5. Offline browser OCR (Tesseract.js assets)

Live bill OCR runs **in the browser** with Tesseract.js. By default, the worker, the WASM core and the English language data are downloaded from a public CDN on first use. For offline sites, serve them yourself:

1. Copy `node_modules/tesseract.js/dist/worker.min.js` and the matching `tesseract.js-core` files into `public/tesseract/`.
2. Download `eng.traineddata.gz` (from the `@tesseract.js-data/eng` package or the tessdata repository) into `public/tesseract/lang/`.
3. Set these variables (they are build-time, `NEXT_PUBLIC_*`):

   ```env
   NEXT_PUBLIC_TESSERACT_WORKER_PATH=/tesseract/worker.min.js
   NEXT_PUBLIC_TESSERACT_CORE_PATH=/tesseract/
   NEXT_PUBLIC_TESSERACT_LANG_PATH=/tesseract/lang
   ```

4. Rebuild.

The sample cases always work offline, because they use pre-computed OCR.

---

## 6. Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `mock` | `mock` \| `ollama` \| `openai-compatible` |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server |
| `OLLAMA_MODEL` | `qwen2.5vl:7b` | Vision model |
| `OPENAI_COMPAT_BASE_URL` | `http://localhost:8000/v1` | Your OpenAI-compatible server |
| `OPENAI_COMPAT_MODEL` | `Qwen/Qwen2.5-VL-7B-Instruct` | Model name on that server |
| `OPENAI_COMPAT_API_KEY` | — | Only if your server needs one |
| `AI_CROSSCHECK_MODEL` | — | Second model for two-reader verification |
| `AI_TIMEOUT_MS` | `90000` | Reader timeout |
| `NEXT_PUBLIC_TESSERACT_*` | — | Self-hosted OCR assets |
| `BHASHINI_*` | — | Optional BHASHINI credentials (see the Government Integration Guide) |
| `NEXT_OUTPUT` | — | Set to `standalone` for Docker builds |

---

## 7. Security hardening checklist (production)

- Serve over **HTTPS** only, behind your reverse proxy (NGINX / API gateway). Set a request size limit of about 12 MB.
- Keep the AI server on a **private network**. Never expose Ollama's port to the internet.
- Add **rate limiting** on `/api/read-prescription`.
- Don't enable request-body logging on the proxy. Prescriptions are health data.
- Pin image digests and run `npm audit` in CI.
- Run a security audit (WASA) before connecting to ABDM production.

---

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| "AI reader (ollama) failed … Falling back" | Check that `OLLAMA_BASE_URL` is reachable from the web container, that the model is pulled (`ollama list`), and the GPU memory |
| Live OCR button fails | No internet for the CDN — self-host the Tesseract assets (§5). Sample cases still work. |
| `npm run generate:samples` fails | `@napi-rs/canvas` couldn't install on your platform. The committed PNGs already work, so this step is optional. |
| Indian scripts show boxes on a server or kiosk | Install Noto fonts (`fonts-noto` on Debian/Ubuntu). Phones and desktops already have them. |
