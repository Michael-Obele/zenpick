# 🔥 ZenPick

**Find the right OpenCode Go model — without burning through your quota.**

[![Netlify Status](https://api.netlify.com/api/v1/badges/91fb6716-5f3e-42ad-87cc-58d7fcc6b1ec/deploy-status)](https://app.netlify.com/projects/zenpick/deploys)

[ZenPick](https://zp.svelte-apps.me/) compares OpenCode Go models and also shows Zed Pro and GitHub Copilot Pro options. It lets you pick a main agent and cheaper sub-agents, inspect plan-scoped prices, and compare plan models, so you can find the pick that matches your task and your budget.

👉 [zp.svelte-apps.me](https://zp.svelte-apps.me/) · [github.com/Michael-Obele/zenpick](https://github.com/Michael-Obele/zenpick)

![ZenPick screenshot](static/screenshot.png)

---

## Why ZenPick

OpenCode Go gives you a single API key to 12+ curated coding models. But which one do you actually use? Some burn through your $60 monthly quota in hours; others last all month. Some are built for frontend UI work, others for long-context agentic work.

ZenPick answers three questions:

1. **Which model fits my task?** — Scenario scores rank every model for Brainstorming, Coding, Agentic, Budget, and Frontend UI use cases.
2. **How fast will it burn my quota?** — Thermal burn badges and request-per-window estimates show you the economics at a glance.
3. **What closed-source model does it replace?** — Migration hints map each Go model to its frontier equivalent (e.g. "if you used Claude Sonnet 4.6, try DeepSeek V4 Pro").

---

## Features

- **🎯 Scenario filters**: OpenCode Go models get a 0 to 100 fit score per scenario. No empty tables, no brittle tag matching.
- **📊 Plan-scoped Compare Models table**: One row per model, with filters for All plans, OpenCode Go, Zed Pro and Copilot Pro (`?plan=go|zed|copilot`). A specific plan shows that plan's price; All plans shows the cheapest input price and the plan badges.
- **🔎 Search across plans**: Search matches model names and plan names, so `zed` or `copilot` finds those rows.
- **🙈 Hide models you don't want**: Hide any row with the eye action; hidden models leave the table and its rankings on every plan. The choice is saved in your browser (localStorage), not the link, and can be restored one by one or all at once.
- **🗂️ Detail drawer for every row**: Go rows keep the full model panel with quota and burn detail. Zed and Copilot rows open a plan drawer with that plan's prices, intelligence, coding, math and SciCode scores plus context, and links to modelgrep and llm-stats.
- **🔥 Thermal burn badges**: Quota-friendly (cyan), moderate (amber), burns fast (red). Burn, quota windows and the price versus performance scatter graph stay OpenCode Go only, and non-Go rows show a dash for those cells.
- **🧩 Agent stack**: Choose a main agent and cheaper sub-agents for OpenCode Go, Zed Pro or GitHub Copilot Pro. The panel shows cost per 100 requests, the saving against an all-main setup, and the monthly requests the pair covers. Nothing joins the comparison until you click **Compare this pair**.
- **🧭 Compact compare workspace**: `/compare` has a plan-filtered searchable picker, a single task-focus row and a collapsed **Build an agent pair** panel that only offers the models already selected. It recommends main/sub from benchmark quality, cost per request and sub quality retention, and calls out bad pairings (a sub that costs more than the main, a big context drop, a plan price cliff). A pair link carries both keys (`?models=plan:id,plan:id`). Every plan renders the same full comparison grid — benchmarks, pricing, context, capabilities, verdict and sources — plus cost / 100, allowance consumed per 100, estimated monthly requests and price burn; the LLM Stats side-by-side link and Ask AI prompt work for Zed and Copilot columns too.
- **🧮 Quota calculator (OpenCode Go only)**: A slider estimates token usage and cost per request against your Go subscription. Zed Pro and Copilot Pro use a monthly allowance, so those plans show a short scope panel that points you to the agent stack instead.
- **⚡ Live data**: Fetches from [modelgrep](https://modelgrep.com) (OpenRouter pricing + Artificial Analysis benchmarks) and [OpenCode Go](https://opencode.ai/v2/docs/console/go). Closed-source plan models fall back to the keyless [llm-stats](https://llm-stats.com) leaderboard indexes when modelgrep leaves a benchmark blank. Cached for 6 hours with stale-while-revalidate.

---

## Plan data

The static plan facts for Zed Pro and GitHub Copilot Pro were checked on 2026-11-01 against the vendor pages:

- [Zed hosted models](https://zed.dev/docs/account/zed-hosted-models)
- [GitHub Copilot supported models](https://docs.github.com/en/copilot/reference/ai-models/supported-models)
- [OpenCode Go](https://opencode.ai/v2/docs/console/go)

Prices and allowances change. Treat the numbers in the app as a snapshot and check the vendor page before you rely on them.

---

## Tech Stack

| Layer      | Technology                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------- |
| Framework  | [Svelte 5](https://svelte.dev) + [SvelteKit](https://kit.svelte.dev)                         |
| Styling    | [Tailwind CSS v4](https://tailwindcss.com)                                                   |
| Components | [shadcn-svelte](https://shadcn-svelte.com) + [Bits UI](https://bits-ui.com)                  |
| Icons      | [Lucide](https://lucide.dev)                                                                 |
| Data       | modelgrep API + llm-stats public indexes + OpenCode Go `/models` endpoint + static plan data |
| Runtime    | [Bun](https://bun.sh)                                                                        |
| Deployment | [Netlify](https://netlify.com)                                                               |

---

## Getting Started

```bash
# Clone
git clone https://github.com/Michael-Obele/zenpick.git
cd zenpick

# Install dependencies
bun install

# Set up environment
cp .env.example .env
# No API keys needed — modelgrep is free and open

# Start dev server
bun run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Project Structure

```
src/
  lib/
    types/models.ts           — Shared type definitions
    server/
      modelgrep.ts            — modelgrep API client
      llm-stats.ts            — keyed llm-stats API client
      llm-stats-public.ts     — keyless llm-stats leaderboard index (benchmark fallback)
      opencode-go.ts          — OpenCode Go /models endpoint
      inference.ts            — Algorithmic tag & scenario scoring
      stack.ts                — Plan data loader with single-flight cache
      catalog.ts              — Merges the Go catalog and static plans into rows
    cache.ts                  — In-memory TTL cache (6h)
    burn.ts                   — Burn rate tier calculations
    catalog.ts                — Cross-plan catalog rows, plan filters and search
    compare-selection.ts      — plan:id compare keys, parsing and resolution
    stack/
      plans.ts                — OpenCode Go, Zed Pro and Copilot Pro plan data
      logic.ts                — Stack resolution, cost and recommendations
      allowance.ts            — Price-based allowance/burn math for static plans
      pairing.ts              — Selection-scoped main/sub pair evaluation and ranking
      build.ts                — Builds plans from the catalog and modelgrep
      search.ts               — Shared stack URL state
    remote/
      models.remote.ts        — getModels(), getStackPlans() and getCatalogRows()
    components/
      FilterBar.svelte        — Scenario pills, search and plan filter
      ModelTable.svelte       — Plan-aware sortable model table
      ModelDrawer.svelte      — Go detail panel with migration hints
      PlanModelDrawer.svelte  — Detail drawer for Zed and Copilot rows
      PlanBadges.svelte       — Plan badges for a catalog row
      ModelCompare.svelte     — Full comparison grid for every plan
      QuotaCalculator.svelte  — Token → quota estimator (OpenCode Go)
      AgentStack/
        AgentStack.svelte     — Main-agent and sub-agent picker
        AgentPairBuilder.svelte — Collapsed pair builder for /compare
        RolePicker.svelte     — Main and sub role pickers
        PlanStrip.svelte      — Plan comparison strip
      ui/                     — shadcn-svelte primitives
  routes/
    +page.svelte              — Home: agent stack, calculator, plan-aware table
    compare/+page.svelte      — Compact compare workspace
    layout.css                — Global styles
static/
  screenshot.png              — README screenshot
docs/
  plans/                      — Design docs
```

---

## Design Docs

- [Architecture & Data Flow](docs/plans/2026-07-04-opencode-compare-design.md)
- [UI Redesign — Thermal Metaphor](docs/plans/2026-07-05-opencode-compare-ui-design.md)
- [Implementation Plan](docs/superpowers/plans/2026-07-05-opencode-compare-ui-implementation.md)

---

## AI & LLM consumption

Because the catalog is rendered client-side, LLM crawlers that cannot run JavaScript would see an empty page. ZenPick therefore serves a dynamically generated **[`/llms.txt`](https://zp.svelte-apps.me/llms.txt)** (the [llmstxt.org](https://llmstxt.org) convention): the live model catalog as plain markdown, generated on request from the same server-side cache the app uses.

- Route: `src/routes/llms.txt/+server.ts` (a `+server.ts` route, the same pattern as a `/sitemap.xml`).
- Content: summary, the full model table (pricing, burn, quota, fit scores, migration hints, per-model llm-stats link), key pages, and data sources.
- Caching: `Cache-Control: public, max-age=600` on top of the 6h in-memory model cache.

---

## Refreshing model data in production

Model data is cached **in-process** (`src/lib/cache.ts`) with a 6h TTL and stale-while-revalidate: a stale request returns the old data immediately and refreshes in the background. That means new upstream models appear automatically within ~6h + one request — but sometimes you want them _now_.

For that there is a secret-protected endpoint:

```bash
curl -X POST https://zp.svelte-apps.me/api/revalidate \
  -H "Authorization: Bearer $REVALIDATE_SECRET"
# → { "ok": true, "models": 32, "durationMs": 1234, "at": "..." }
```

`POST /api/revalidate` forces a fresh upstream fetch (bypassing the TTL) and rebuilds both the model cache and the frontier snapshot. Point a Netlify build hook, a scheduled GitHub Action, or a manual `curl` at it.

### The lifecycle ledger (separate, 24h cache)

`/debug?section=lifecycle` shows an advisory ledger of when each model was live on OpenCode Go, plus models.dev's canonical benchmarks. It caches separately with a **24h** TTL, because building it sweeps ~140 GitHub Atom feeds — a sweep must never block a catalog rebuild, so the default revalidation leaves it alone.

To force just that rebuild (e.g. after a model was retired):

```bash
curl -X POST 'https://zp.svelte-apps.me/api/revalidate?scope=lifecycle' \
  -H "Authorization: Bearer $REVALIDATE_SECRET"
# → { "ok": true, "scope": "lifecycle", "models": 144, "benchmarks": 304,
#     "builtAt": 1792…, "durationMs": 4123, "at": "..." }
```

(`models` is the ledger's row count and `benchmarks` the canonical benchmark rows of that build. They move with the catalog, so treat the numbers above as illustrative.)

`scope=lifecycle` rebuilds the lifecycle ledger **and** the canonical benchmark index together — they share the live-catalog universe, so they must not disagree — and caches the result under a single key. A failed rebuild keeps the previously cached report and answers `500` rather than reporting the failure as a success. `scope` accepts `all` (the default — catalog + frontier) or `lifecycle`; anything else returns `400`. The `/debug` ledger renders its build timestamp and flags itself once it is more than 24h old, so a stale `alive` row beside a freshly rebuilt catalog is visible rather than silent.

One thing it does **not** do: `/debug` reads the ledger from its own `getModelLifecycle()` query, separate from the catalog's `getModels()`. The page's Refresh button rebuilds only the catalog, so it never re-sweeps the Atom feeds — that is the point, since a ~140-feed sweep must not block a catalog rebuild. A lifecycle rebuild therefore lands in the browser on the next page load.

- **Setup**: set `REVALIDATE_SECRET` (any long random string) in your local `.env` **and** in the Netlify environment. If it is unset the endpoint returns `500`; a wrong/missing token returns `401`.
- **Effect**: only the instance that handles the request is invalidated (the cache is per-instance memory). On a single warm serverless instance that is the whole app; with multiple instances the rest converge as their own TTLs lapse. Making it global would require a shared cache (Netlify Blobs / KV / Redis).
- **Client pages**: an already-open tab keeps its current data until reload or navigation. A fresh page load (or `getModels().refresh()`) picks up the rebuilt cache.

---

## License

MIT
