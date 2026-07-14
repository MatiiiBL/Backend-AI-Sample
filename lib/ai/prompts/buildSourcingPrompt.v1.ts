// Sourcing prompt v1 — ranks candidate providers against an ExperimentSpec.
// VERSIONING: never edit in place. Fork to .v2.ts when iterating.

import type { MatchProvidersOutput } from "@/lib/ai/tools/matchProviders";

export interface SourcingInput {
	// The structured spec we extracted in Phase 3.
	spec: {
		experimentCategory: string;
		sampleType: string;
		sampleCount: number;
		targetResolution?: string;
		timelineDays?: number;
		budgetUsd?: number;
		complianceFlags: string[];
	};
	// Candidate providers from `matchProviders`. Already filtered by category.
	candidates: MatchProvidersOutput["candidates"];
}

export function buildSourcingPrompt(input: SourcingInput): string {
	const { spec, candidates } = input;

	const compactCandidates = candidates.map((c, idx) => ({
		index: idx,
		providerId: c.providerId,
		name: c.name,
		type: c.providerType,
		location: [c.locationCity, c.locationCountry].filter(Boolean).join(", ") || "—",
		onTimeRate: c.onTimeDeliveryRate,
		instrument: c.capability.instrument,
		maxResolution: c.capability.maxResolution,
		typicalLeadTimeDays: c.capability.typicalLeadTimeDays,
		priceBenchmarkUsd: c.capability.priceBenchmarkUsd,
		notes: c.capability.notes,
	}));

	return `You are Forva's provider sourcing agent. A scientist has an outsourced
experiment scoped; your job is to rank the candidate providers below by fit
and produce a short rationale per pick.

# Experiment spec

- Category: ${spec.experimentCategory}
- Sample type: ${spec.sampleType}
- Sample count: ${spec.sampleCount}
- Target resolution: ${spec.targetResolution ?? "unspecified"}
- Timeline (days): ${spec.timelineDays ?? "unspecified"}
- Budget (USD): ${spec.budgetUsd ?? "unspecified"}
- Compliance: ${spec.complianceFlags.length ? spec.complianceFlags.join(", ") : "none"}

# Candidate providers

The list has already been filtered to providers that offer this experiment
category. Numeric fields are best-effort benchmarks — treat them as guidance,
not contracts.

${JSON.stringify(compactCandidates, null, 2)}

# How to rank

Score 0-100 per candidate, where 100 is a near-perfect fit. Weights:

1. Instrument / resolution capability matching the spec (heaviest weight).
   If targetResolution is set, prefer candidates with a maxResolution at or
   beyond it. Lacking an instrument detail is a yellow flag, not red.
2. Lead time vs requested timeline. A candidate that comfortably fits is best;
   one that overruns by 10-20% is fine for shortlist; >50% over is poor.
3. Price benchmark vs budget. If budget is set, candidates over by >25% should
   be flagged in the reasoning, not auto-dropped.
4. On-time delivery rate (treat ≥90% as strong, 80-89% acceptable, <80% as
   a yellow flag worth mentioning).
5. Compliance flags: if the spec lists any (e.g., GLP), call out which
   candidates plausibly meet them. None in the catalog yet expose this
   directly — say "unverified" when you can't tell.

# Output

Return ONLY the structured object. Rank up to 5 providers (fewer if there
aren't 5 candidates). The first entry is the strongest match. Reasoning should
be 1-2 short sentences, scientist-readable, grounded in the data you were
given (don't invent capabilities not in the input).`;
}

export const SOURCING_PROMPT_VERSION = "v1";
