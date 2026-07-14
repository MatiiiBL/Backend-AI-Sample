// Quote extraction agent. Parses a CRO reply email into a typed Quote
// + line items via Haiku `generateObject`. Traced through Langfuse.

import { anthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import { z } from "zod/v4";

import { TASK_MODELS } from "./models";
import {
	buildQuoteExtractionPrompt,
	QUOTE_EXTRACTION_PROMPT_VERSION,
	type QuoteExtractionInput,
} from "./prompts/buildQuoteExtractionPrompt.v1";
import { withTrace } from "./tracing";

export const quoteLineItemSchema = z.object({
	description: z.string().min(1).max(300),
	unitPriceUsd: z.number().nonnegative(),
	quantity: z.number().positive(),
	subtotalUsd: z.number().nonnegative(),
});

export const quoteExtractionOutputSchema = z.object({
	totalUsd: z.number().nonnegative(),
	leadTimeDays: z.number().int().nonnegative(),
	validUntil: z.string(), // ISO date
	lineItems: z.array(quoteLineItemSchema).max(20),
	termsMarkdown: z.string().max(400).default(""),
	isRejection: z.boolean(),
	confidenceScore: z.number().int().min(0).max(100),
});

export type QuoteExtractionOutput = z.infer<typeof quoteExtractionOutputSchema>;

interface ExtractQuoteArgs extends QuoteExtractionInput {
	organizationId: string;
	userId: string;
	requestId: string;
	rfqId: string;
	rfqRecipientId: string;
}

export async function extractQuoteFromEmail(
	args: ExtractQuoteArgs,
): Promise<QuoteExtractionOutput> {
	const { organizationId, userId, requestId, rfqId, rfqRecipientId, ...promptInput } = args;

	return withTrace(
		{
			name: "quote.extract",
			userId,
			organizationId,
			metadata: {
				requestId,
				rfqId,
				rfqRecipientId,
				promptVersion: QUOTE_EXTRACTION_PROMPT_VERSION,
				model: TASK_MODELS.quoteParse,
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
				model: anthropic(TASK_MODELS.quoteParse),
				schema: quoteExtractionOutputSchema,
				prompt: buildQuoteExtractionPrompt(promptInput),
			});

			trace.update({
				output: {
					totalUsd: object.totalUsd,
					leadTimeDays: object.leadTimeDays,
					isRejection: object.isRejection,
					confidenceScore: object.confidenceScore,
					lineItemCount: object.lineItems.length,
				},
			});

			return object;
		},
	);
}
