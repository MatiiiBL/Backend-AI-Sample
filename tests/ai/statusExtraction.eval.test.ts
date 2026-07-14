// Status extraction evals. Opt in via FORVA_RUN_AI_EVALS=1 (run via `pnpm test:ai`).
// Each case hits real Anthropic + costs ~$0.003 of Haiku tokens.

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
		};
		providerName: string;
	};
	expected: {
		statusType?:
			| "kickoff"
			| "sample_received"
			| "in_progress"
			| "data_collected"
			| "blocker"
			| "slipped"
			| "completed";
		isBlocker?: boolean;
		minConfidence?: number;
		maxConfidence?: number;
		needsClarification?: boolean;
	};
}

const SHOULD_RUN = process.env.FORVA_RUN_AI_EVALS === "1";

const datasetPath = path.join(process.cwd(), "lib/ai/evals/statusExtraction.json");
const dataset: EvalCase[] = SHOULD_RUN
	? (JSON.parse(readFileSync(datasetPath, "utf-8")) as EvalCase[])
	: [];

describe.skipIf(!SHOULD_RUN)("statusExtraction.eval", () => {
	for (const ec of dataset) {
		it(`${ec.id}`, { timeout: 30_000 }, async () => {
			const { extractStatusFromEmail } = await import("@/lib/ai/status");

			const result = await extractStatusFromEmail({
				organizationId: "eval-org",
				userId: "eval-user",
				requestId: `eval-${ec.id}`,
				providerId: `eval-provider-${ec.id}`,
				...ec.input,
			});

			if (ec.expected.statusType !== undefined) {
				expect(result.statusType).toBe(ec.expected.statusType);
			}
			if (ec.expected.isBlocker !== undefined) {
				expect(result.isBlocker).toBe(ec.expected.isBlocker);
			}
			if (ec.expected.needsClarification === true) {
				expect(result.statusText).toBe("needs_clarification");
			}
			if (ec.expected.minConfidence !== undefined) {
				expect(result.confidenceScore).toBeGreaterThanOrEqual(ec.expected.minConfidence);
			}
			if (ec.expected.maxConfidence !== undefined) {
				expect(result.confidenceScore).toBeLessThanOrEqual(ec.expected.maxConfidence);
			}
		});
	}
});
