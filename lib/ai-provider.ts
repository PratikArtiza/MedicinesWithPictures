import { getSampleCase } from "./registry";
import { buildUserPrompt, SYSTEM_PROMPT, type BillHint } from "./ai/prompt";
import { parseModelReply, RX_JSON_SCHEMA } from "./ai/schema";
import { similarity } from "./fuzzy";
import type { ProviderName, RxReadItem, RxReadResult } from "./types";

/**
 * Pluggable prescription-reader adapter.
 *
 *   AI_PROVIDER=mock               (default) offline, deterministic, zero cost.
 *                                  Sample cases return pre-computed reads; uploads
 *                                  fall back to manual entry (no AI needed).
 *   AI_PROVIDER=ollama             self-hosted open-weight vision model
 *                                  (e.g. qwen2.5vl, gemma3) — data never leaves
 *                                  your server, no per-scan cost.
 *   AI_PROVIDER=openai-compatible  any OpenAI-compatible endpoint you host
 *                                  (vLLM, LM Studio, llama.cpp server, an
 *                                  IndiaAI / NIC GPU cluster, …).
 *
 * Optional AI_CROSSCHECK_MODEL runs a second model and lowers confidence
 * wherever the two reads disagree ("two independent readers" safety net).
 */

export interface ReadRequest {
  caseId?: string | null;
  /** Base64 image data (no data: prefix). */
  imageBase64?: string | null;
  mimeType?: string | null;
  billHints: BillHint[];
}

export interface PrescriptionReader {
  name: ProviderName;
  model?: string;
  read(req: ReadRequest): Promise<RxReadResult>;
}

export interface AiConfig {
  provider: ProviderName;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiApiKey: string | null;
  crossCheckModel: string | null;
  timeoutMs: number;
}

export function readConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const raw = (env.AI_PROVIDER ?? "mock").trim().toLowerCase();
  const provider: ProviderName =
    raw === "ollama" ? "ollama" : raw === "openai-compatible" || raw === "openai" ? "openai-compatible" : "mock";
  return {
    provider,
    ollamaBaseUrl: (env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/+$/, ""),
    ollamaModel: env.OLLAMA_MODEL ?? "qwen2.5vl:7b",
    openaiBaseUrl: (env.OPENAI_COMPAT_BASE_URL ?? "http://localhost:8000/v1").replace(/\/+$/, ""),
    openaiModel: env.OPENAI_COMPAT_MODEL ?? "Qwen/Qwen2.5-VL-7B-Instruct",
    openaiApiKey: env.OPENAI_COMPAT_API_KEY || null,
    crossCheckModel: env.AI_CROSSCHECK_MODEL || null,
    timeoutMs: Number(env.AI_TIMEOUT_MS ?? 90000),
  };
}

// ------------------------------------------------------------------ mock

export const mockReader: PrescriptionReader = {
  name: "mock",
  model: "pre-computed demo reads",
  async read(req) {
    const sample = getSampleCase(req.caseId);
    if (sample) {
      return {
        provider: "mock",
        model: sample.precomputedRxRead.model ?? "pre-computed demo read",
        items: structuredClone(sample.precomputedRxRead.items),
        advice: sample.precomputedRxRead.advice ?? null,
        warnings: [
          "Demo mode: this prescription read was PRE-COMPUTED for the sample case. Connect a self-hosted vision model (Ollama / OpenAI-compatible) to read real handwriting.",
        ],
      };
    }
    return {
      provider: "manual",
      items: [],
      advice: null,
      requiresManualEntry: true,
      warnings: [
        "No AI model is connected, so the handwriting is not read automatically. The bill has been read — please enter how each medicine should be taken.",
      ],
    };
  },
};

// ------------------------------------------------------------------ http helpers

async function postJson(url: string, body: unknown, headers: Record<string, string>, timeoutMs: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} from ${new URL(url).host}: ${text.slice(0, 200)}`);
    }
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ ollama

export function ollamaReader(cfg: AiConfig, model = cfg.ollamaModel): PrescriptionReader {
  return {
    name: "ollama",
    model,
    async read(req) {
      if (!req.imageBase64) throw new Error("No prescription image supplied");
      const started = Date.now();
      const data = (await postJson(
        `${cfg.ollamaBaseUrl}/api/chat`,
        {
          model,
          stream: false,
          format: RX_JSON_SCHEMA,
          options: { temperature: 0 },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(req.billHints), images: [req.imageBase64] },
          ],
        },
        {},
        cfg.timeoutMs,
      )) as { message?: { content?: string } };
      const content = data.message?.content ?? "";
      const parsed = parseModelReply(content);
      return {
        provider: "ollama",
        model,
        items: parsed.items,
        advice: parsed.advice,
        warnings: [],
        durationMs: Date.now() - started,
      };
    },
  };
}

// ------------------------------------------------------------------ openai-compatible

export function openAiCompatibleReader(cfg: AiConfig, model = cfg.openaiModel): PrescriptionReader {
  return {
    name: "openai-compatible",
    model,
    async read(req) {
      if (!req.imageBase64) throw new Error("No prescription image supplied");
      const started = Date.now();
      const mime = req.mimeType || "image/jpeg";
      const data = (await postJson(
        `${cfg.openaiBaseUrl}/chat/completions`,
        {
          model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: [
                { type: "text", text: buildUserPrompt(req.billHints) },
                { type: "image_url", image_url: { url: `data:${mime};base64,${req.imageBase64}` } },
              ],
            },
          ],
        },
        cfg.openaiApiKey ? { authorization: `Bearer ${cfg.openaiApiKey}` } : {},
        cfg.timeoutMs,
      )) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content ?? "";
      const parsed = parseModelReply(content);
      return {
        provider: "openai-compatible",
        model,
        items: parsed.items,
        advice: parsed.advice,
        warnings: [],
        durationMs: Date.now() - started,
      };
    },
  };
}

// ------------------------------------------------------------------ two-reader cross-check

/** Merge two independent reads: any disagreement lowers confidence and adds a note. */
export function mergeReads(primary: RxReadResult, second: RxReadResult): RxReadResult {
  const used = new Set<number>();
  const items: RxReadItem[] = primary.items.map((a) => {
    let bestIdx = -1;
    let bestScore = 0;
    second.items.forEach((b, j) => {
      if (used.has(j)) return;
      const s = similarity(a.brandRead, b.brandRead);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = j;
      }
    });
    if (bestIdx < 0 || bestScore < 0.7) {
      return {
        ...a,
        confidence: { ...a.confidence, brand: Math.min(a.confidence.brand, 0.5) },
        note: [a.note, "Second reader did not find this line."].filter(Boolean).join(" "),
      };
    }
    used.add(bestIdx);
    const b = second.items[bestIdx];
    const disagreements: string[] = [];
    if ((a.pattern ?? a.frequencyCode) !== (b.pattern ?? b.frequencyCode)) disagreements.push("dose");
    if ((a.durationDays ?? null) !== (b.durationDays ?? null)) disagreements.push("duration");
    if ((a.food ?? "any") !== (b.food ?? "any")) disagreements.push("food timing");
    if (!disagreements.length) return a;
    return {
      ...a,
      confidence: {
        brand: a.confidence.brand,
        dose: disagreements.includes("dose") || disagreements.includes("food timing") ? Math.min(a.confidence.dose, 0.5) : a.confidence.dose,
        duration: disagreements.includes("duration") ? Math.min(a.confidence.duration, 0.5) : a.confidence.duration,
      },
      note: [a.note, `Readers disagree on ${disagreements.join(", ")}.`].filter(Boolean).join(" "),
    };
  });
  second.items.forEach((b, j) => {
    if (!used.has(j)) {
      items.push({
        ...b,
        confidence: { ...b.confidence, brand: Math.min(b.confidence.brand, 0.5) },
        note: [b.note, "Only the second reader found this line."].filter(Boolean).join(" "),
      });
    }
  });
  return {
    ...primary,
    model: `${primary.model} + ${second.model}`,
    items,
    warnings: [...primary.warnings, ...second.warnings],
  };
}

// ------------------------------------------------------------------ orchestration

export function getReaders(cfg: AiConfig): PrescriptionReader[] {
  if (cfg.provider === "ollama") {
    return [ollamaReader(cfg), ...(cfg.crossCheckModel ? [ollamaReader(cfg, cfg.crossCheckModel)] : [])];
  }
  if (cfg.provider === "openai-compatible") {
    return [
      openAiCompatibleReader(cfg),
      ...(cfg.crossCheckModel ? [openAiCompatibleReader(cfg, cfg.crossCheckModel)] : []),
    ];
  }
  return [mockReader];
}

export async function readPrescription(req: ReadRequest, cfg: AiConfig = readConfig()): Promise<RxReadResult> {
  const readers = getReaders(cfg);
  if (readers[0].name === "mock") return mockReader.read(req);

  if (!req.imageBase64) {
    const fallback = await mockReader.read(req);
    return { ...fallback, warnings: ["No prescription image was supplied.", ...fallback.warnings] };
  }
  try {
    const results = await Promise.all(readers.map((r) => r.read(req)));
    return results.length > 1 ? mergeReads(results[0], results[1]) : results[0];
  } catch (err) {
    const fallback = await mockReader.read(req);
    const reason = err instanceof Error ? err.message : String(err);
    return {
      ...fallback,
      warnings: [`AI reader (${cfg.provider}) failed: ${reason}. Falling back.`, ...fallback.warnings],
    };
  }
}
