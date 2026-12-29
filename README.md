# imSME MicroFlex — Decisioning & Routing Engine (static replica)

A browser-only replica of the **imSME MicroFlex** guarantee-eligibility and
smart-routing engine, published for demonstration while the hosted service is
unavailable.

**Live:** https://nazrulh-creator.github.io/imsme-microflex-demo/

## What this is

The real engine is a FastAPI service. GitHub Pages serves static files only, so
this bundle pairs the engine's **actual UI** with a **snapshot of its API** —
604 responses recorded from engine **v0.40.2** running locally, covering both the
LIVE and TEST environments.

Everything you see is the engine's own output: 58 demonstration samples, 61
decisions, per-model PDs, confidence scores, score-contribution waterfalls,
plain-language explanations, hash-chained audit traces and the guarantee
economics book.

## What works, and what does not

| | |
|---|---|
| Browse every screen in both environments | ✅ |
| Open any of the 61 recorded decisions | ✅ |
| Demonstration → run any of the 58 samples | ✅ |
| Explain this decision · Audit trace · Technical view | ✅ |
| Guarantee economics, model registry, configuration | ✅ |
| **Score a brand-new applicant from typed input** | ❌ — Submit returns the recorded worked-sample decision |
| **Governed mutations** (scheme changes, resets, erase) | ❌ — inert |
| Credit report (Word) download | ❌ — generated server-side |

A chip in the bottom-left corner marks the replica so it is never mistaken for
the live service.

## How it works

`static-api.js` intercepts `window.fetch` before `app.js` loads and answers every
`/v1/*` call from `api-data.json`, matching on method and path with an
environment-aware fallback. No application code was modified.

## Rebuilding the snapshot

Run the engine locally, then re-record:

```bash
cd imsme-microflex-engine
MICROFLEX_DATA_DIR=/tmp/snap .venv/bin/python -m uvicorn app.main:app --port 8420
# POST /v1/demo/run/{id} for each sample, then crawl every GET in /openapi.json
# for ?env=live and ?env=test, writing {"<METHOD> <path>": <response>} to api-data.json
```

## Status

Pre-production reference implementation. All scheme thresholds — including the
eligible-PD ceiling — are governed parameters, not hardcoded constants. Figures
are indicative expectations under governed assumptions, pending validation
against realised guarantee experience.
