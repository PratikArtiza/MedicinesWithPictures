import type { TranslationProvider } from "./index";

/**
 * BHASHINI (ULCA) adapter — Government of India language platform.
 *
 * Flow (per BHASHINI developer docs):
 *  1. "Pipeline config" call → POST https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline
 *     headers: userID, ulcaApiKey
 *     body: { pipelineTasks:[{ taskType, config:{ language:{ sourceLanguage, targetLanguage? } } }],
 *             pipelineRequestConfig:{ pipelineId } }
 *     → returns serviceId per task and pipelineInferenceAPIEndPoint { callbackUrl, inferenceApiKey { name, value } }
 *  2. "Pipeline compute" call → POST callbackUrl with header [inferenceApiKey.name]: inferenceApiKey.value
 *     body: { pipelineTasks:[{ taskType, config:{ language, serviceId, ... } }], inputData:{ input:[{ source }] } }
 *
 * Status: implemented against the documented contract and unit-tested with a
 * mocked fetch. It has NOT been exercised against live BHASHINI credentials in
 * this prototype. Register at the BHASHINI onboarding portal to obtain a
 * userID, ULCA API key and pipeline ID.
 */

export interface BhashiniOptions {
  userId: string;
  ulcaApiKey: string;
  pipelineId: string;
  configUrl?: string;
  fetchImpl?: typeof fetch;
}

interface PipelineConfigResponse {
  pipelineResponseConfig?: {
    taskType: string;
    config: { serviceId: string; language: { sourceLanguage: string; targetLanguage?: string } }[];
  }[];
  pipelineInferenceAPIEndPoint?: {
    callbackUrl: string;
    inferenceApiKey: { name: string; value: string };
  };
}

const DEFAULT_CONFIG_URL = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline";

export class BhashiniProvider implements TranslationProvider {
  readonly name = "bhashini";
  private readonly opts: Required<Omit<BhashiniOptions, "fetchImpl">> & { fetchImpl: typeof fetch };
  private cache = new Map<string, { serviceId: string; callbackUrl: string; key: { name: string; value: string } }>();

  constructor(opts: BhashiniOptions) {
    this.opts = {
      configUrl: DEFAULT_CONFIG_URL,
      fetchImpl: opts.fetchImpl ?? fetch,
      ...opts,
    } as typeof this.opts;
  }

  private async configure(taskType: "translation" | "tts", source: string, target?: string) {
    const cacheKey = `${taskType}|${source}|${target ?? ""}`;
    const hit = this.cache.get(cacheKey);
    if (hit) return hit;
    const res = await this.opts.fetchImpl(this.opts.configUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        userID: this.opts.userId,
        ulcaApiKey: this.opts.ulcaApiKey,
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType,
            config: { language: target ? { sourceLanguage: source, targetLanguage: target } : { sourceLanguage: source } },
          },
        ],
        pipelineRequestConfig: { pipelineId: this.opts.pipelineId },
      }),
    });
    if (!res.ok) throw new Error(`BHASHINI config failed: HTTP ${res.status}`);
    const json = (await res.json()) as PipelineConfigResponse;
    const serviceId = json.pipelineResponseConfig?.[0]?.config?.[0]?.serviceId;
    const endpoint = json.pipelineInferenceAPIEndPoint;
    if (!serviceId || !endpoint) throw new Error("BHASHINI config response missing serviceId or endpoint");
    const entry = { serviceId, callbackUrl: endpoint.callbackUrl, key: endpoint.inferenceApiKey };
    this.cache.set(cacheKey, entry);
    return entry;
  }

  async translate(texts: string[], source: string, target: string): Promise<string[]> {
    if (source === target) return texts;
    const cfg = await this.configure("translation", source, target);
    const res = await this.opts.fetchImpl(cfg.callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json", [cfg.key.name]: cfg.key.value },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: "translation",
            config: { language: { sourceLanguage: source, targetLanguage: target }, serviceId: cfg.serviceId },
          },
        ],
        inputData: { input: texts.map((source) => ({ source })) },
      }),
    });
    if (!res.ok) throw new Error(`BHASHINI translation failed: HTTP ${res.status}`);
    const json = (await res.json()) as { pipelineResponse?: { output?: { target: string }[] }[] };
    const out = json.pipelineResponse?.[0]?.output?.map((o) => o.target);
    if (!out || out.length !== texts.length) throw new Error("BHASHINI translation returned an unexpected shape");
    return out;
  }

  async speak(text: string, language: string, gender: "female" | "male" = "female"): Promise<string | null> {
    const cfg = await this.configure("tts", language);
    const res = await this.opts.fetchImpl(cfg.callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json", [cfg.key.name]: cfg.key.value },
      body: JSON.stringify({
        pipelineTasks: [
          { taskType: "tts", config: { language: { sourceLanguage: language }, serviceId: cfg.serviceId, gender } },
        ],
        inputData: { input: [{ source: text }] },
      }),
    });
    if (!res.ok) throw new Error(`BHASHINI TTS failed: HTTP ${res.status}`);
    const json = (await res.json()) as { pipelineResponse?: { audio?: { audioContent: string }[] }[] };
    return json.pipelineResponse?.[0]?.audio?.[0]?.audioContent ?? null;
  }
}
