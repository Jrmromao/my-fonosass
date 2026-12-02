---
inclusion: always
---

# API responses and logging

Full rules: `.kiro/rules.md`, sections "API responses", "Logging" and
"Gradual migration". In short:

- API routes answer with `apiOk(...)` / `apiError(...)` from
  `lib/api/response.ts`: `{ success: true, data? }` or
  `{ success: false, error }`. The error is a short pt-BR message, never
  internal details.
- Log with `logger` from `lib/logger.ts`, never `console.*`. `logger.error`
  also reports to Sentry. Context carries ids and codes only, never personal
  data (LGPD).
- Boy scout rule: when you touch an existing file, move it to both helpers
  in the same change, update its client if the response shape changes, and
  keep or add its tests. Don't migrate untouched files in bulk.
