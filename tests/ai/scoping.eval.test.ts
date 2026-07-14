// Scoping agent evals. Hits the real Anthropic API — each run costs tokens.
// Opt in with: `pnpm test:ai`
// Default `pnpm test` skips this file (no static import of lib/ai — that
// transitively imports lib/env.ts which throws when API keys aren't loaded).

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

interface EvalCase {
	id: string;
	input: {
		naturalLanguageDescription: string;
		hintedCategory?: string;
		hintedTimelineDays?: number;
		hintedBudgetUsd?: number;
	};
	expected: {
		experimentCategory?: string;
		sampleCount?: number;
		minTimelineDays?: number;
		maxTimelineDays?: number;
		needsClarification?: boolean;
		minConfidence?: number;
		minClarificationQuestions?: number;
	};
}

const SHOULD_RUN = process.env.FORVA_RUN_AI_EVALS === "1";

const datasetPath = path.join(process.cwd(), "lib/ai/evals/scoping.json");
const dataset: EvalCase[] = SHOULD_RUN
	? (JSON.parse(readFileSync(datasetPath, "utf-8")) as EvalCase[])
	: [];

describe.skipIf(!SHOULD_RUN)("scoping.eval", () => {
	for (const ec of dataset) {
		it(`${ec.id}`, { timeout: 30_000 }, async () => {
			// Dynamic import so the env-validating module chain doesn't load when
			// the suite is skipped under the default `pnpm test`.
			const { runScoping } = await import("@/lib/ai/scoping");

			const result = await runScoping({
				organizationId: "eval-org",
				userId: "eval-user",
				requestId: `eval-${ec.id}`,
				...ec.input,
			});

			if (ec.expected.experimentCategory) {
				expect(result.experimentCategory).toBe(ec.expected.experimentCategory);
			}
			if (ec.expected.sampleCount !== undefined) {
				expect(result.sampleCount).toBe(ec.expected.sampleCount);
			}
			if (ec.expected.minTimelineDays !== undefined && ec.expected.maxTimelineDays !== undefined) {
				expect(result.timelineDays).toBeGreaterThanOrEqual(ec.expected.minTimelineDays);
				expect(result.timelineDays).toBeLessThanOrEqual(ec.expected.maxTimelineDays);
			}
			if (ec.expected.needsClarification !== undefined) {
				expect(result.needsClarification).toBe(ec.expected.needsClarification);
			}
			if (ec.expected.minConfidence !== undefined) {
				expect(result.confidenceScore).toBeGreaterThanOrEqual(ec.expected.minConfidence);
			}
			if (ec.expected.minClarificationQuestions !== undefined) {
				expect(result.clarificationQuestions.length).toBeGreaterThanOrEqual(
					ec.expected.minClarificationQuestions,
				);
			}
		});
	}
});
