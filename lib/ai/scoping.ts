// Scoping agent — runs the v1 scoping prompt through Claude Haiku via the
// Vercel AI SDK's `generateObject`. Returns a typed ExperimentSpec plus
// optional clarification questions when the description is too thin.

import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod/v4";

import { experimentCategoryEnum } from "@/lib/db/schema/enums";

import { TASK_MODELS } from "./models";
import {
	buildScopingPrompt,
	SCOPING_PROMPT_VERSION,
	type ScopingInput,
} from "./prompts/buildScopingPrompt.v1";
import { withTrace } from "./tracing";

// The structured output schema we hand to generateObject. Mirrors the
// experimentSpec table columns but lives here because we transform some
// fields (e.g. numeric → decimal) before persisting.
export const scopingOutputSchema = z.object({
	experimentCategory: z.enum(experimentCategoryEnum.enumValues),
	sampleType: z.string().min(1),
	sampleCount: z.number().int().min(1),
	targetResolution: z.string().optional(),
	timelineDays: z.number().int().positive().optional(),
	complianceFlags: z.array(z.string()).default([]),
	needsClarification: z.boolean(),
	clarificationQuestions: z.array(z.string()).default([]),
	confidenceScore: z.number().int().min(0).max(100),
});

export type ScopingOutput = z.infer<typeof scopingOutputSchema>;

interface RunScopingArgs extends ScopingInput {
	organizationId: string;
	userId: string;
	requestId: string;
}

export async function runScoping(args: RunScopingArgs): Promise<ScopingOutput> {
	const { organizationId, userId, requestId, ...input } = args;
	const prompt = buildScopingPrompt(input);

	return withTrace(
		{
			name: "scoping.extract",
			userId,
			organizationId,
			metadata: {
				requestId,
				promptVersion: SCOPING_PROMPT_VERSION,
				model: TASK_MODELS.scoping,
			},
		},
		async (trace) => {
			trace.update({ input: { description: input.naturalLanguageDescription } });

			const { object } = await generateObject({
				model: anthropic(TASK_MODELS.scoping),
				schema: scopingOutputSchema,
				prompt,
			});

			// Output is logged to Langfuse minus the raw description — we already
			// recorded that as the trace input. Don't double-store potentially
			// sensitive sample text.
			trace.update({
				output: {
					experimentCategory: object.experimentCategory,
					sampleCount: object.sampleCount,
					needsClarification: object.needsClarification,
					confidenceScore: object.confidenceScore,
				},
			});

			return object;
		},
	);
}
