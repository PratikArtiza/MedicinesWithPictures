import { z } from "zod";
import type { RxReadItem } from "../types";

/**
 * Strict schema for whatever a vision-language model returns. Anything that
 * does not validate is rejected — the app then falls back to manual entry
 * rather than trusting a malformed read.
 */

const confidence = z.number().min(0).max(1);

export const RxItemSchema = z.object({
  rawText: z.string().max(300).optional(),
  brandRead: z.string().min(1).max(120),
  matchedBillIndex: z.number().int().min(0).max(50).nullable().optional(),
  pattern: z
    .string()
    .regex(/^(\d(\.\d)?|½)-(\d(\.\d)?|½)-(\d(\.\d)?|½)$/)
    .nullable()
    .optional(),
  frequencyCode: z.enum(["OD", "BD", "TDS", "QID", "HS", "SOS", "STAT"]).nullable().optional(),
  food: z.enum(["before", "after", "with", "empty", "any"]).nullable().optional(),
  durationDays: z.number().int().positive().max(365).nullable().optional(),
  sos: z.boolean().optional(),
  maxPerDay: z.number().int().positive().max(12).nullable().optional(),
  amountPerIntake: z.number().positive().max(50).nullable().optional(),
  confidence: z.object({ brand: confidence, dose: confidence, duration: confidence }),
  note: z.string().max(300).optional(),
});

export const RxReadSchema = z.object({
  items: z.array(RxItemSchema).max(25),
  advice: z.string().max(600).nullable().optional(),
});

export type RxReadPayload = z.infer<typeof RxReadSchema>;

/** JSON Schema handed to Ollama's structured-output `format` option. */
export const RX_JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          rawText: { type: "string" },
          brandRead: { type: "string" },
          matchedBillIndex: { type: ["integer", "null"] },
          pattern: { type: ["string", "null"] },
          frequencyCode: { type: ["string", "null"], enum: ["OD", "BD", "TDS", "QID", "HS", "SOS", "STAT", null] },
          food: { type: ["string", "null"], enum: ["before", "after", "with", "empty", "any", null] },
          durationDays: { type: ["integer", "null"] },
          sos: { type: "boolean" },
          maxPerDay: { type: ["integer", "null"] },
          confidence: {
            type: "object",
            properties: {
              brand: { type: "number" },
              dose: { type: "number" },
              duration: { type: "number" },
            },
            required: ["brand", "dose", "duration"],
          },
          note: { type: "string" },
        },
        required: ["brandRead", "confidence"],
      },
    },
    advice: { type: ["string", "null"] },
  },
  required: ["items"],
} as const;

/** Extract the first JSON object from a model reply (tolerates ```json fences and chatter). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in model reply");
  return JSON.parse(candidate.slice(start, end + 1));
}

/** Normalise common model quirks (½ written as 0.5, "1 - 0 - 1" spacing, upper-case enums). */
export function preNormalize(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as { items?: unknown[] };
  if (!Array.isArray(obj.items)) return raw;
  obj.items = obj.items.map((it) => {
    if (!it || typeof it !== "object") return it;
    const item = { ...(it as Record<string, unknown>) };
    if (typeof item.pattern === "string") {
      item.pattern = item.pattern.replace(/\s+/g, "").replace(/[–—]/g, "-").replace(/0\.5/g, "½");
      if (!/^(\d(\.\d)?|½)-(\d(\.\d)?|½)-(\d(\.\d)?|½)$/.test(item.pattern as string)) item.pattern = null;
    }
    if (typeof item.frequencyCode === "string") item.frequencyCode = item.frequencyCode.toUpperCase();
    if (typeof item.food === "string") item.food = item.food.toLowerCase();
    if (item.durationDays != null) item.durationDays = Math.round(Number(item.durationDays)) || null;
    const c = (item.confidence ?? {}) as Record<string, unknown>;
    const clamp = (v: unknown) => Math.max(0, Math.min(1, Number(v ?? 0.5)));
    item.confidence = { brand: clamp(c.brand), dose: clamp(c.dose), duration: clamp(c.duration) };
    return item;
  });
  return obj;
}

export function parseModelReply(text: string): { items: RxReadItem[]; advice: string | null } {
  const parsed = RxReadSchema.parse(preNormalize(extractJson(text)));
  return { items: parsed.items as RxReadItem[], advice: parsed.advice ?? null };
}
