"use client";

import { useEffect, useState } from "react";
import { asset } from "@/lib/runtime";

/** Loads public/pill-photos/manifest.json once and shares it between cards. */
let cache: Promise<Record<string, string>> | null = null;

function loadManifest(): Promise<Record<string, string>> {
  cache ??= fetch(asset("/pill-photos/manifest.json"))
    .then((r) => (r.ok ? r.json() : { photos: {} }))
    .then((j: { photos?: Record<string, string> }) => j.photos ?? {})
    .catch(() => ({}));
  return cache;
}

export function usePillPhoto(drugId: string | null | undefined): string | null {
  const [file, setFile] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!drugId) return;
    loadManifest().then((m) => {
      if (alive) setFile(m[drugId] ? asset(`/pill-photos/${m[drugId]}`) : null);
    });
    return () => {
      alive = false;
    };
  }, [drugId]);
  return file;
}
