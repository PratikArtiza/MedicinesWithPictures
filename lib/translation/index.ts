/**
 * Translation & speech provider seam.
 *
 * Today the app ships a static, reviewed-on-paper dictionary (lib/i18n.ts and
 * the per-salt texts in data/indian_drugs.json) for 6 languages.
 * BhashiniProvider shows how the same interface is served by the Government
 * of India's BHASHINI (ULCA) pipeline for all 22 scheduled languages,
 * including text-to-speech for low-literacy and visually impaired patients.
 */

export interface TranslationProvider {
  readonly name: string;
  translate(texts: string[], source: string, target: string): Promise<string[]>;
  /** Returns base64 audio (wav) or null when TTS is not available. */
  speak?(text: string, language: string, gender?: "female" | "male"): Promise<string | null>;
}

/** No-op provider: returns the input unchanged (used when no service is configured). */
export const identityProvider: TranslationProvider = {
  name: "static-dictionary",
  async translate(texts) {
    return texts;
  },
};

export { BhashiniProvider } from "./bhashini";
