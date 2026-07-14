// Sourcing agent. Fetches candidate providers (deterministic SQL via
// matchProviders), then asks Claude Sonnet to rank them with reasoning.
// Result is a typed shortlist (rank + score + reasoning per provider).

import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod/v4";

import { TASK_MODELS } from "./models";
import {
	buildSourcingPrompt,
	SOURCING_PROMPT_VERSION,
	type SourcingInput,
} from "./prompts/buildSourcingPrompt.v1";
import { type MatchProvidersOutput, matchProvidersTool } from "./tools/matchProviders";
import { withTrace } from "./tracing";

type Candidate = MatchProvidersOutput["candidates"][number];

// Schema for the LLM's ranked output. The agent picks up to 5 providers.
export const sourcingOutputSchema = z.object({
	rankings: z
		.array(
			z.object({
				providerId: z.string().uuid(),
				rank: z.number().int().min(1).max(5),
				score: z.number().min(0).max(100),
				reasoning: z.string().min(1).max(500),
			}),
		)
		.min(1)
		.max(5),
});

export type SourcingOutput = z.infer<typeof sourcingOutputSchema>;

interface RunSourcingArgs {
	organizationId: string;
	userId: string;
	requestId: string;
	spec: SourcingInput["spec"];
}

export interface SourcingResult {
	rankings: SourcingOutput["rankings"];
	// Pass-through of the candidate details so the UI can render them without
	// re-querying. Indexed by providerId for easy lookup.
	candidatesById: Record<string, Candidate>;
}

export async function runSourcing(args: RunSourcingArgs): Promise<SourcingResult> {
	const { organizationId, userId, requestId, spec } = args;

	return withTrace(
		{
			name: "sourcing.rank",
			userId,
			organizationId,
			metadata: {
				requestId,
				promptVersion: SOURCING_PROMPT_VERSION,
				model: TASK_MODELS.provider_sourcing,
				experimentCategory: spec.experimentCategory,
			},
		},
		async (trace) => {
			// Step 1: pull candidates via the deterministic tool.
			const { candidates } = await matchProvidersTool.handler({
				experimentCategory: spec.experimentCategory as Parameters<
					typeof matchProvidersTool.handler
				>[0]["experimentCategory"],
			});

			trace.update({ input: { spec, candidateCount: candidates.length } });

			if (candidates.length === 0) {
				// No providers in the catalog for this category. Surface empty,
				// don't burn an LLM call.
				const empty: SourcingResult = { rankings: [], candidatesById: {} };
				trace.update({ output: { rankingCount: 0, reason: "no_candidates" } });
				return empty;
			}

			// Step 2: rank with the LLM. Sonnet for judgment quality.
			const { object } = await generateObject({
				model: anthropic(TASK_MODELS.provider_sourcing),
				schema: sourcingOutputSchema,
				prompt: buildSourcingPrompt({ spec, candidates }),
			});

			// Build a lookup so the UI doesn't need to re-fetch the candidates.
			const candidatesById: Record<string, Candidate> = Object.fromEntries(
				candidates.map((c) => [c.providerId, c]),
			);

			trace.update({
				output: {
					rankingCount: object.rankings.length,
					topProviderId: object.rankings[0]?.providerId,
					topScore: object.rankings[0]?.score,
				},
			});

			return { rankings: object.rankings, candidatesById };
		},
	);
}
