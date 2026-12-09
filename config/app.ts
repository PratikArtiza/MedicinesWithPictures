/**
 * Central product identity. Rename the product here and everything else
 * (header, metadata, FHIR identifiers, docs links in the UI) follows.
 */
export const APP = {
  name: "DoseVeda",
  tagline: "Know your medicines — every dose, in your language.",
  shortDescription:
    "Receipt-assisted prescription reader and multilingual patient medicine guide for India.",
  version: "0.1.0",
  status: "Open-source prototype — not a medical device",
  author: "Pratik Renu",
  email: "pratikrenu@gmail.com",
  repo: "https://github.com/PratikArtiza/MedicinesWithPictures",
  license: "Apache-2.0",
  /** Identifier namespace used inside generated FHIR bundles. */
  fhirIdentifierSystem: "https://github.com/PratikArtiza/MedicinesWithPictures/fhir-id",
} as const;
