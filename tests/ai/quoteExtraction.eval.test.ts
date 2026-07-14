// Quote extraction evals. Opt in via FORVA_RUN_AI_EVALS=1 (run via `pnpm test:ai`).
// Each case hits real Anthropic + costs ~$0.005 of Haiku tokens.

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

interface EvalCase {
	id: string;
	input: {
		rawEmailText: string;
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
			budgetUsd?: number;
		};
		providerName: string;
	};
	expected: {
		isRejection?: boolean;
		totalUsd?: number;
		minTotalUsd?: number;
		maxTotalUsd?: number;
		minLeadTimeDays?: number;
		maxLeadTimeDays?: number;
		minLineItems?: number;
		minConfidence?: number;
	};
}

const SHOULD_RUN = process.env.FORVA_RUN_AI_EVALS === "1";

const datasetPath = path.join(process.cwd(), "lib/ai/evals/quoteExtraction.json");
const dataset: EvalCase[] = SHOULD_RUN
	? (JSON.parse(readFileSync(datasetPath, "utf-8")) as EvalCase[])
	: [];

describe.skipIf(!SHOULD_RUN)("quoteExtraction.eval", () => {
	for (const ec of dataset) {
		it(`${ec.id}`, { timeout: 30_000 }, async () => {
			// Dynamic import so default `pnpm test` doesn't load env-validating modules.
			const { extractQuoteFromEmail } = await import("@/lib/ai/quote");

			const result = await extractQuoteFromEmail({
				organizationId: "eval-org",
				userId: "eval-user",
				requestId: `eval-${ec.id}`,
				rfqId: `eval-rfq-${ec.id}`,
				rfqRecipientId: `eval-recipient-${ec.id}`,
				...ec.input,
			});

			if (ec.expected.isRejection !== undefined) {
				expect(result.isRejection).toBe(ec.expected.isRejection);
			}
			if (ec.expected.totalUsd !== undefined) {
				// Allow ±5% tolerance — the agent sometimes rounds.
				const lo = ec.expected.totalUsd * 0.95;
				const hi = ec.expected.totalUsd * 1.05;
				expect(result.totalUsd).toBeGreaterThanOrEqual(lo);
				expect(result.totalUsd).toBeLessThanOrEqual(hi);
			}
			if (ec.expected.minTotalUsd !== undefined) {
				expect(result.totalUsd).toBeGreaterThanOrEqual(ec.expected.minTotalUsd);
			}
			if (ec.expected.maxTotalUsd !== undefined) {
				expect(result.totalUsd).toBeLessThanOrEqual(ec.expected.maxTotalUsd);
			}
			if (ec.expected.minLeadTimeDays !== undefined) {
				expect(result.leadTimeDays).toBeGreaterThanOrEqual(ec.expected.minLeadTimeDays);
			}
			if (ec.expected.maxLeadTimeDays !== undefined) {
				expect(result.leadTimeDays).toBeLessThanOrEqual(ec.expected.maxLeadTimeDays);
			}
			if (ec.expected.minLineItems !== undefined) {
				expect(result.lineItems.length).toBeGreaterThanOrEqual(ec.expected.minLineItems);
			}
			if (ec.expected.minConfidence !== undefined) {
				expect(result.confidenceScore).toBeGreaterThanOrEqual(ec.expected.minConfidence);
			}
		});
	}
});
