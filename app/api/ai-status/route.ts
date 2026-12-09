import { connection } from "next/server";
import { readConfig } from "@/lib/ai-provider";

/** GET /api/ai-status — which reader is configured (never exposes secrets). */
export async function GET() {
  // Read environment at request time, not at build time.
  await connection();
  const cfg = readConfig();
  const model =
    cfg.provider === "ollama" ? cfg.ollamaModel : cfg.provider === "openai-compatible" ? cfg.openaiModel : null;
  return Response.json(
    {
      provider: cfg.provider,
      model,
      crossCheckModel: cfg.crossCheckModel,
      endpointHost:
        cfg.provider === "ollama"
          ? safeHost(cfg.ollamaBaseUrl)
          : cfg.provider === "openai-compatible"
            ? safeHost(cfg.openaiBaseUrl)
            : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}
