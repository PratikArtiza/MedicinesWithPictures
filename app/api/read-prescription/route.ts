import { z } from "zod";
import { readPrescription } from "@/lib/ai-provider";

/**
 * POST /api/read-prescription
 *
 * Reads a handwritten prescription, grounded by the printed bill.
 * Privacy: the server keeps nothing — no image, text or result is stored or
 * logged. Only PII-free bill hints (medicine names and quantities) and the
 * (optionally header-masked) prescription image are accepted.
 */

const BodySchema = z.object({
  caseId: z.string().max(64).nullable().optional(),
  imageBase64: z
    .string()
    .max(12_000_000)
    .regex(/^[A-Za-z0-9+/=]*$/)
    .nullable()
    .optional(),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]).nullable().optional(),
  billHints: z
    .array(
      z.object({
        index: z.number().int().min(0).max(50),
        printed: z.string().max(160),
        brand: z.string().max(160).optional(),
        composition: z.string().max(200).optional(),
        qty: z.number().nullable().optional(),
      }),
    )
    .max(30),
});

export async function POST(request: Request) {
  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const result = await readPrescription({
    caseId: body.caseId ?? null,
    imageBase64: body.imageBase64 ?? null,
    mimeType: body.mimeType ?? null,
    billHints: body.billHints,
  });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
}
