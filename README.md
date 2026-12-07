# Backend-AI-Sample

The AI layer of Forva, a web app that helps biotech scientists outsource
experiments (cryo-EM, X-ray crystallography, NMR, proteomics, sequencing) to
CROs and core facilities. A scientist describes the experiment in plain
English; the app turns that into a spec, shortlists providers, drafts the
request-for-quote emails and then reads the replies.

This repo is a copy of `lib/ai/` and its eval tests from the full app,
committed here in July 2026, to show how the LLM side is built: typed outputs,
versioned prompts, tracing and small eval sets. The rest of the app (database,
UI, email plumbing) is private and isn't here, so this is code to read, not
something you can run as is.

## What's in it

| Step | File | Model | What it does |
| --- | --- | --- | --- |
| Scope | `lib/ai/scoping.ts` | Haiku | Free-text description → typed spec (category, sample type and count, resolution, timeline, compliance flags), plus clarifying questions when the description is too thin |
| Source | `lib/ai/sourcing.ts` | Sonnet | A database query with no LLM (`lib/ai/tools/matchProviders.ts`) pulls active providers for the category; one LLM call ranks up to 5 of them with a score and a short reason |
| Draft RFQ | `lib/ai/rfq.ts` | Sonnet | One quote-request email per call, meant to run once per shortlisted provider (prompt v2) |
| Send RFQ | `lib/ai/tools/sendRfq.ts` | none | Writes an audit log entry, sends the email through Resend, records the email thread |
| Parse quote | `lib/ai/quote.ts` | Haiku | Provider reply → total, lead time, line items, terms, and whether it's a decline |
| Parse status | `lib/ai/status.ts` | Haiku | Provider update → milestone (kickoff … completed), blocker flag, delay in days |
| Link to ELN | `lib/ai/tools/linkEln.ts` | none | Stub: records a trace and returns the given experiment ID or a placeholder; no electronic lab notebook (ELN) is contacted |

How it's put together:

- Each LLM step is a single `generateObject` call (Vercel AI SDK, Anthropic
  provider) against a Zod schema, so the output comes back typed and
  validated.
- Prompts are plain functions in `lib/ai/prompts/`, versioned by file name
  (`.v1.ts`, `.v2.ts`); the convention is to fork a new version rather than
  edit one in place. The RFQ prompt has a v1 and a v2; `rfq.ts` uses v2.
- Every LLM step runs inside `withTrace` (`lib/ai/tracing.ts`), which records
  a Langfuse trace with IDs, the prompt version and the model.
- Model choice per task lives in `lib/ai/models.ts`.

## What it doesn't do

- No step lets the model call tools or loop. Sourcing is a database query
  followed by one ranking call. The tool objects in `lib/ai/tools/` carry Zod
  input/output schemas so they could be handed to an agent later, but their
  handlers don't validate against them and are called directly from code
  (`sendRfq` and `linkEln` have no caller in this repo). Some comments in the
  code describe sourcing as a multi-step agent with tool use; it isn't yet.
- `lib/ai/budgets.ts` defines per-task USD caps and an `assertBudget` helper,
  but nothing calls it, so no spend cap is enforced.
- `rfqRouting` shows up in `models.ts` and `budgets.ts` but has no
  implementation, and the `OPUS` model entry is unused.
- The quote prompt (v1) tells the model to default `validUntil` to "30 days
  from today" but never gives it today's date.

## Evals

13 cases in `lib/ai/evals/` (scoping 4, sourcing 3, quote 3,
status 3), run by the Vitest files in `tests/ai/`. They call the real
Anthropic API (sourcing also needs the provider database) and are skipped
unless `FORVA_RUN_AI_EVALS=1` is set.

The tests check individual fields against expected values or bounds, not whole
outputs:

- Scoping: category, sample count, timeline range, whether it asks for
  clarification (with at least one question when it should), minimum
  confidence.
- Sourcing: a minimum number of ranked providers, ranks running 1..N, every
  ranked provider coming from the candidate list, and in one case the top
  pick's typical lead time being at most 1.5× a 14-day target.
- Quote: decline flag, total (within ±5% of an expected figure, or inside a
  range), lead-time range, at least one line item, minimum confidence.
- Status: milestone, blocker flag, the `needs_clarification` text for an email
  with no status in it, confidence bounds.

The sourcing dataset has a `topProviderCategory` field that the test never
checks. No eval results are committed.

## How to run

It doesn't run on its own. There's no `package.json`, `tsconfig.json` or
Vitest config, and the code imports these modules from the full app, which
aren't included:

- `@/lib/env`: validated environment variables
- `@/lib/db`, `@/lib/db/schema`, `@/lib/db/schema/enums`: Drizzle client,
  tables and enums
- `@/lib/db/queries/audit`, `@/lib/db/queries/email`, `@/lib/db/queries/rfq`
- `@/lib/integrations/resend/client`

To reuse it, put `lib/` and `tests/` in a TypeScript project with an `@/*`
alias pointing at the project root (in `tsconfig.json`, and resolved by
Vitest too), provide those modules, and install `ai`, `@ai-sdk/anthropic`,
`zod` (imported as `zod/v4`), `langfuse`, `drizzle-orm` and `vitest`. The
full app used `ai` 6, `@ai-sdk/anthropic` 3, `zod` 4, `langfuse` 3,
`drizzle-orm` 0.45 and Vitest 4; other major versions may need changes. With
`ANTHROPIC_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and
`LANGFUSE_HOST` set, run from the project root:

```bash
FORVA_RUN_AI_EVALS=1 npx vitest run tests/ai
```

The test comments mention `pnpm test:ai`; that script belongs to the full
app's `package.json`, which isn't in this repo. These steps haven't been
tried outside the original app.
