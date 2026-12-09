import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeReads, readConfig, readPrescription } from "@/lib/ai-provider";
import { parseModelReply } from "@/lib/ai/schema";
import { parseBillText } from "@/lib/bill-parser";
import { reconcile } from "@/lib/crosscheck";
import { buildPrescriptionBundle } from "@/lib/fhir";
import { ALL_STRINGS } from "@/lib/i18n";
import { localRegistry, sampleCases } from "@/lib/registry";
import { BhashiniProvider } from "@/lib/translation";
import { LANGS, type RxReadResult } from "@/lib/types";

afterEach(() => vi.unstubAllGlobals());

const hints = [{ index: 0, printed: "TELMA 40 TAB", brand: "Telma 40", qty: 30 }];

const modelJson = JSON.stringify({
  items: [
    {
      brandRead: "Telma 40",
      matchedBillIndex: 0,
      pattern: "1 - 0 - 0",
      frequencyCode: "od",
      food: "ANY",
      durationDays: 30,
      sos: false,
      confidence: { brand: 0.9, dose: 0.8, duration: 1.4 },
    },
  ],
  advice: null,
});

describe("AI adapters", () => {
  it("defaults to the offline mock provider", () => {
    expect(readConfig({}).provider).toBe("mock");
    expect(readConfig({ AI_PROVIDER: "ollama" }).provider).toBe("ollama");
    expect(readConfig({ AI_PROVIDER: "openai-compatible" }).provider).toBe("openai-compatible");
  });

  it("mock returns pre-computed reads for samples and manual entry otherwise", async () => {
    const sample = await readPrescription({ caseId: "case1-acute", billHints: [] }, readConfig({}));
    expect(sample.items).toHaveLength(4);
    const upload = await readPrescription({ caseId: null, billHints: [] }, readConfig({}));
    expect(upload.requiresManualEntry).toBe(true);
  });

  it("parses and normalises a model reply (fences, spacing, casing, clamping)", () => {
    const parsed = parseModelReply("```json\n" + modelJson + "\n```");
    expect(parsed.items[0].pattern).toBe("1-0-0");
    expect(parsed.items[0].frequencyCode).toBe("OD");
    expect(parsed.items[0].food).toBe("any");
    expect(parsed.items[0].confidence.duration).toBe(1);
  });

  it("rejects malformed model output", () => {
    expect(() => parseModelReply("I cannot read this prescription.")).toThrow();
    expect(() => parseModelReply('{"items":[{"brandRead":""}]}')).toThrow();
  });

  it("calls Ollama /api/chat with the image and JSON schema", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ message: { content: modelJson } }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await readPrescription(
      { imageBase64: "AAAA", billHints: hints },
      readConfig({ AI_PROVIDER: "ollama", OLLAMA_BASE_URL: "http://gpu.local:11434/", OLLAMA_MODEL: "qwen2.5vl:7b" }),
    );
    expect(res.provider).toBe("ollama");
    expect(res.items[0].brandRead).toBe("Telma 40");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://gpu.local:11434/api/chat");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("qwen2.5vl:7b");
    expect(body.messages[1].images).toEqual(["AAAA"]);
    expect(body.format).toBeTypeOf("object");
  });

  it("calls an OpenAI-compatible endpoint with a data-URL image", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: modelJson } }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await readPrescription(
      { imageBase64: "BBBB", mimeType: "image/png", billHints: hints },
      readConfig({ AI_PROVIDER: "openai-compatible", OPENAI_COMPAT_BASE_URL: "http://vllm.local/v1", OPENAI_COMPAT_API_KEY: "k" }),
    );
    expect(res.provider).toBe("openai-compatible");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://vllm.local/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer k");
    const body = JSON.parse(String(init.body));
    expect(body.messages[1].content[1].image_url.url).toBe("data:image/png;base64,BBBB");
  });

  it("falls back safely when the AI server fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    const res = await readPrescription(
      { caseId: null, imageBase64: "AAAA", billHints: hints },
      readConfig({ AI_PROVIDER: "ollama" }),
    );
    expect(res.requiresManualEntry).toBe(true);
    expect(res.warnings[0]).toMatch(/failed/);
  });

  it("lowers confidence where two readers disagree", () => {
    const base = parseModelReply(modelJson);
    const a: RxReadResult = { provider: "ollama", model: "a", warnings: [], items: base.items };
    const b: RxReadResult = {
      provider: "ollama",
      model: "b",
      warnings: [],
      items: [{ ...base.items[0], durationDays: 15 }],
    };
    const merged = mergeReads(a, b);
    expect(merged.items[0].confidence.duration).toBeLessThanOrEqual(0.5);
    expect(merged.items[0].note).toMatch(/disagree/);
  });
});

describe("FHIR bundle (ABDM PrescriptionRecord shape)", () => {
  const c = sampleCases[0];
  const bill = parseBillText(c.precomputedBillOcr);
  const { items } = reconcile(bill.lines, { provider: "mock", warnings: [], ...c.precomputedRxRead });
  const bundle = buildPrescriptionBundle({ items, authoredOn: "2026-12-09T10:42:00+05:30", advice: c.rxAdvice }) as {
    type: string;
    meta: { profile: string[] };
    entry: { fullUrl: string; resource: Record<string, unknown> }[];
  };

  it("is a document bundle whose first entry is a PrescriptionRecord Composition", () => {
    expect(bundle.type).toBe("document");
    expect(bundle.meta.profile[0]).toMatch(/DocumentBundle$/);
    const first = bundle.entry[0].resource as { resourceType: string; meta: { profile: string[] }; type: { coding: { code: string }[] } };
    expect(first.resourceType).toBe("Composition");
    expect(first.meta.profile[0]).toMatch(/PrescriptionRecord$/);
    expect(first.type.coding[0].code).toBe("440545006");
  });

  it("contains one MedicationRequest per medicine, referenced from the Composition", () => {
    const meds = bundle.entry.filter((e) => e.resource.resourceType === "MedicationRequest");
    expect(meds).toHaveLength(4);
    const comp = bundle.entry[0].resource as { section: { entry?: { reference: string }[] }[] };
    const refs = comp.section[0].entry!.map((e) => e.reference);
    expect(refs).toEqual(meds.map((m) => m.fullUrl));
  });

  it("maps shorthand to FHIR timing codes and never leaks PII", () => {
    const text = JSON.stringify(bundle);
    expect(text).toContain('"PCM"');
    expect(text).toContain('"HS"');
    expect(text).toContain('"asNeededBoolean":true');
    expect(text).not.toContain("Ramesh");
    expect(text).not.toContain("9800000001");
  });
});

describe("multilingual content completeness", () => {
  it("has all six languages for every UI string", () => {
    for (const [key, entry] of Object.entries(ALL_STRINGS)) {
      for (const lang of LANGS) expect(entry[lang], `${key}.${lang}`).toBeTruthy();
    }
  });

  it("has purpose and two cautions in all six languages for every salt", () => {
    for (const d of localRegistry.all()) {
      const salt = localRegistry.salt(d.saltId);
      expect(salt, d.id).toBeDefined();
      for (const lang of LANGS) {
        expect(salt!.purpose[lang], `${salt!.id}.${lang}`).toBeTruthy();
        expect(salt!.cautions[lang]).toHaveLength(2);
      }
    }
  });

  it("every sample case references images and known drugs", () => {
    for (const c of sampleCases) {
      expect(c.images.bill).toMatch(/\.(png|jpe?g)$/);
      const bill = parseBillText(c.precomputedBillOcr);
      expect(bill.lines.every((l) => localRegistry.get(l.drugId))).toBe(true);
    }
  });
});

describe("BHASHINI adapter (mocked network)", () => {
  it("runs the config → compute flow for translation", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("getModelsPipeline")) {
        return new Response(
          JSON.stringify({
            pipelineResponseConfig: [{ taskType: "translation", config: [{ serviceId: "svc-1", language: { sourceLanguage: "en", targetLanguage: "hi" } }] }],
            pipelineInferenceAPIEndPoint: { callbackUrl: "https://infer.example/pipeline", inferenceApiKey: { name: "Authorization", value: "tok" } },
          }),
        );
      }
      return new Response(JSON.stringify({ pipelineResponse: [{ output: [{ target: "सुबह" }] }] }));
    });
    const p = new BhashiniProvider({ userId: "u", ulcaApiKey: "k", pipelineId: "p", fetchImpl: fetchMock as unknown as typeof fetch });
    await expect(p.translate(["Morning"], "en", "hi")).resolves.toEqual(["सुबह"]);
    const computeInit = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1];
    expect((computeInit.headers as Record<string, string>).Authorization).toBe("tok");
  });
});
