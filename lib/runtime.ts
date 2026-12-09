/**
 * Build-time switches (inlined by Next.js because they start with NEXT_PUBLIC_).
 *
 * NEXT_PUBLIC_STATIC_DEMO=true  — static GitHub Pages demo: no server, no AI;
 *                                 the sample cases run fully in the browser.
 * NEXT_PUBLIC_BASE_PATH         — sub-path the site is served from, e.g.
 *                                 "/MedicinesWithPictures" on GitHub Pages.
 */
export const STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === "true";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefix a /public asset path with the base path (plain <img>/fetch are not auto-prefixed). */
export function asset(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") ? `${BASE_PATH}${path}` : path;
}
