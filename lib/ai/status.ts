// Execution status extraction agent. Parses a provider status email into a
// typed ExecutionStatus update via Haiku `generateObject`. Traced through
// Langfuse. Mirror of `lib/ai/quote.ts` — same shape, different output.

import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod/v4";

import { TASK_MODELS } from "./models";
import {
	buildStatusExtractionPrompt,
	STATUS_EXTRACTION_PROMPT_VERSION,
	type StatusExtractionInput,
} from "./prompts/buildStatusExtractionPrompt.v1";
import { withTrace } from "./tracing";

// Matches `execution_status_type` enum in lib/db/schema/enums.ts.
export const statusTypeSchema = z.enum([
	"kickoff",
	"sample_received",
	"in_progress",
	"data_collected",
	"blocker",
	"slipped",
	"completed",
]);

export const statusExtractionOutputSchema = z.object({
	statusType: statusTypeSchema,
	statusText: z.string().min(1).max(600),
	isBlocker: z.boolean(),
	blockerReason: z.string().max(200).default(""),
	estimatedDelayDays: z.number().int().nonnegative().default(0),
	confidenceScore: z.number().int().min(0).max(100),
});

export type StatusExtractionOutput = z.infer<typeof statusExtractionOutputSchema>;

interface ExtractStatusArgs extends StatusExtractionInput {
	organizationId: string;
	userId: string;
	requestId: string;
	providerId: string;
}

export async function extractStatusFromEmail(
	args: ExtractStatusArgs,
): Promise<StatusExtractionOutput> {
	const { organizationId, userId, requestId, providerId, ...promptInput } = args;

	return withTrace(
		{
			name: "status.extract",
			userId,
			organizationId,
			metadata: {
				requestId,
				providerId,
				promptVersion: STATUS_EXTRACTION_PROMPT_VERSION,
				model: TASK_MODELS.statusParse,
			},
		},
		async (trace) => {
			trace.update({
				input: {
					providerName: promptInput.providerName,
					emailLength: promptInput.rawEmailText.length,
				},
			});

			const { object } = await generateObject({
				model: anthropic(TASK_MODELS.statusParse),
				schema: statusExtractionOutputSchema,
				prompt: buildStatusExtractionPrompt(promptInput),
			});

			trace.update({
				output: {
					statusType: object.statusType,
					isBlocker: object.isBlocker,
					estimatedDelayDays: object.estimatedDelayDays,
					confidenceScore: object.confidenceScore,
				},
			});

			return object;
		},
	);
}
