// RFQ drafting agent. One LLM call per shortlisted provider — generates a
// personalized subject + body. Sonnet for tone judgment.

import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod/v4";

import { TASK_MODELS } from "./models";
import {
	buildRfqPrompt,
	RFQ_PROMPT_VERSION,
	type RfqPromptInput,
} from "./prompts/buildRfqPrompt.v2";
import { withTrace } from "./tracing";

export const rfqDraftSchema = z.object({
	subject: z.string().min(5).max(120),
	bodyMarkdown: z.string().min(50).max(4000),
});

export type RfqDraft = z.infer<typeof rfqDraftSchema>;

interface DraftRfqArgs extends RfqPromptInput {
	organizationId: string;
	userId: string;
	requestId: string;
	providerId: string;
}

export async function draftRfqForProvider(args: DraftRfqArgs): Promise<RfqDraft> {
	const { organizationId, userId, requestId, providerId, ...promptInput } = args;

	return withTrace(
		{
			name: "rfq.draft",
			userId,
			organizationId,
			metadata: {
				requestId,
				providerId,
				promptVersion: RFQ_PROMPT_VERSION,
				model: TASK_MODELS.rfqDraft,
			},
		},
		async (trace) => {
			trace.update({
				input: {
					providerName: promptInput.provider.name,
					experimentCategory: promptInput.spec.experimentCategory,
				},
			});

			const { object } = await generateObject({
				model: anthropic(TASK_MODELS.rfqDraft),
				schema: rfqDraftSchema,
				prompt: buildRfqPrompt(promptInput),
			});

			trace.update({
				output: {
					subjectLength: object.subject.length,
					bodyLength: object.bodyMarkdown.length,
				},
			});

			return object;
		},
	);
}
