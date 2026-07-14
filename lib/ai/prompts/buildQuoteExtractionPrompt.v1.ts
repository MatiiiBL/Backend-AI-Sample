// Quote extraction prompt v1 — parses a provider's RFQ reply email into a
// structured quote (total, lead time, line items, validity).
//
// Inputs: the raw email body (text or markdown), plus the original RFQ spec
// for context (helps the agent realize when a number in the email is a
// per-sample price vs. a total).
//
// VERSIONING: fork to .v2.ts when iterating; never edit in place.

export interface QuoteExtractionInput {
	rawEmailText: string;
	// Context — the original request the provider was responding to.
	spec: {
		experimentCategory: string;
		sampleType: string;
		sampleCount: number;
		budgetUsd?: number;
	};
	providerName: string;
}

export function buildQuoteExtractionPrompt(input: QuoteExtractionInput): string {
	const { rawEmailText, spec, providerName } = input;

	return `You are Forva's quote-parsing agent. A CRO replied to our request for
quote. Extract the pricing structure into a typed object.

# Original request context

We asked ${providerName} for a quote on:
- ${spec.sampleType}, ${spec.sampleCount} sample(s)
- Category: ${spec.experimentCategory}
${spec.budgetUsd ? `- Our budget envelope: $${spec.budgetUsd.toLocaleString()}` : ""}

# The reply email

"""
${rawEmailText}
"""

# What to extract

- \`totalUsd\`: total quoted price in USD. If the email quotes a per-sample
  price, multiply by sample count and use the total. If quoted in a non-USD
  currency, convert at a current rough rate and add a note in \`termsMarkdown\`
  flagging the conversion.

- \`leadTimeDays\`: lead time from receipt of samples to data delivery, in
  days. If they give a range ("3-4 weeks"), pick the LATER value (more
  conservative for planning).

- \`validUntil\`: ISO date string for quote validity. If not specified,
  default to 30 days from today.

- \`lineItems\`: array of itemized charges. Each entry has \`description\`
  (what the line covers), \`unitPriceUsd\`, \`quantity\`, \`subtotalUsd\`.
  If the email gives a bundled total with no itemization, return a single
  line item with description "Bundled quote" and the full total.

- \`termsMarkdown\`: short summary of any notable terms — MTA requirements,
  payment terms, what's included/excluded, conditions. Plain text or short
  markdown is fine. ≤ 400 chars.

- \`isRejection\`: true ONLY if the email is the provider declining (not
  quoting). Examples: "we're at capacity", "this doesn't fit our scope",
  "we don't do this technique". When true, all numeric fields can be 0
  and \`termsMarkdown\` should explain the decline reason.

- \`confidenceScore\`: 0-100. Lower this when the email is ambiguous or
  numbers are scattered across paragraphs of prose.

# Rules

1. Don't invent numbers not in the email. If they say "we'll send a formal
   quote next week", \`isRejection: false\` but \`confidenceScore: <30\` and
   \`termsMarkdown\` explaining the deferral.
2. Strip pleasantries from termsMarkdown — keep only operationally relevant
   conditions.
3. If multiple distinct prices are offered (e.g., rush vs. standard), default
   to the standard one and mention the alternative in termsMarkdown.
4. Currency is USD throughout. Flag any conversion explicitly.

Return ONLY the structured object.`;
}

export const QUOTE_EXTRACTION_PROMPT_VERSION = "v1";
