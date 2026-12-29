# Contributing

BayNotes Open Waveforms is a public, offline-first educational and diagnostic measurement project.

- Contributions must be original, synthetic or explicitly licensed for redistribution under compatible terms. Document origin, physical signal units, sample interval, channel setup, intended use and expected measurable behavior.
- Never include VINs, repair order numbers, identifying filenames or metadata, customer or shop records, vendor-provided reference captures, proprietary drivers or SDK binaries. Do not upload real vehicle data unless you have documented redistribution rights and have independently reviewed it for identifiers.
- Do not label a synthetic signal "known good." Vehicle-specific reference captures require provenance and operating conditions. Measurements must not imply an automatic diagnosis.
- Add deterministic fixtures and tests for changes. Run `npm test` before opening a pull request.
- Prefer local processing without external dependencies or telemetry. Describe changes to import formats, numeric assumptions and limitations.

For suspected security/privacy problems, avoid publishing real data in an issue. Use GitHub's private reporting mechanism if available, or report only a non-identifying reproduction.
