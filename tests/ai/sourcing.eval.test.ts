// Sourcing agent evals. Hits real Anthropic + Neon — opt in via env.
// Default `pnpm test` skips this file because the import chain validates
// env vars at module load.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

interface EvalCase {
	id: string;
	spec: {
		experimentCategory:
			| "cryoem"
			| "xray_crystallography"
			| "nmr"
			| "proteomics"
			| "sequencing"
			| "structural_biology_other";
		sampleType: string;
		sampleCount: number;
		targetResolution?: string;
		timelineDays?: number;
		budgetUsd?: number;
		complianceFlags: string[];
	};
	expected: {
		minRankings: number;
		topProviderCategory?: string;
		// If set, the top-ranked provider's typicalLeadTimeDays should be within
		// 1.5× of this value. Catches "agent picked something with a 30-day lead
		// time for a 14-day request" failures.
		leadTimePreferenceDays?: number;
	};
}

const SHOULD_RUN = process.env.FORVA_RUN_AI_EVALS === "1";

const datasetPath = path.join(process.cwd(), "lib/ai/evals/sourcing.json");
const dataset: EvalCase[] = SHOULD_RUN
	? (JSON.parse(readFileSync(datasetPath, "utf-8")) as EvalCase[])
	: [];

describe.skipIf(!SHOULD_RUN)("sourcing.eval", () => {
	for (const ec of dataset) {
		it(`${ec.id}`, { timeout: 30_000 }, async () => {
			const { runSourcing } = await import("@/lib/ai/sourcing");

			const result = await runSourcing({
				organizationId: "eval-org",
				userId: "eval-user",
				requestId: `eval-${ec.id}`,
				spec: ec.spec,
			});

			expect(result.rankings.length).toBeGreaterThanOrEqual(ec.expected.minRankings);

			// Rank values must be 1..N with no gaps and no duplicates.
			const ranks = result.rankings.map((r) => r.rank).sort((a, b) => a - b);
			expect(ranks).toEqual(Array.from({ length: ranks.length }, (_, i) => i + 1));

			// Every ranked provider must be one of the candidates returned by the
			// tool (sanity check that the agent isn't fabricating providerIds).
			const candidateIds = new Set(Object.keys(result.candidatesById));
			for (const r of result.rankings) {
				expect(candidateIds.has(r.providerId)).toBe(true);
			}

			if (ec.expected.leadTimePreferenceDays !== undefined) {
				const top = result.rankings[0];
				expect(top).toBeDefined();
				if (!top) return;
				const cand = result.candidatesById[top.providerId];
				const lead = cand?.capability.typicalLeadTimeDays ?? null;
				if (lead !== null) {
					expect(lead).toBeLessThanOrEqual(ec.expected.leadTimePreferenceDays * 1.5);
				}
			}
		});
	}
});
