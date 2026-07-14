// Scoping prompt v1 — extracts a structured ExperimentSpec from a scientist's
// plain-English description of an outsourced experiment.
//
// VERSIONING: never edit a shipped prompt in place. Fork to .v2.ts when iterating
// — keeps Langfuse traces interpretable across versions and lets us A/B safely.

export interface ScopingInput {
	naturalLanguageDescription: string;
	// Optional hints from the form. May be undefined if user only filled the free text.
	hintedCategory?: string;
	hintedTimelineDays?: number;
	hintedBudgetUsd?: number;
}

export function buildScopingPrompt(input: ScopingInput): string {
	const { naturalLanguageDescription, hintedCategory, hintedTimelineDays, hintedBudgetUsd } = input;

	const hintsBlock = [
		hintedCategory ? `User-flagged experiment category: ${hintedCategory}` : null,
		hintedTimelineDays ? `User-flagged timeline: ${hintedTimelineDays} days` : null,
		hintedBudgetUsd ? `User-flagged budget: $${hintedBudgetUsd.toLocaleString()}` : null,
	]
		.filter(Boolean)
		.join("\n");

	return `You are Forva's scoping agent. A scientist at a mid-size biotech has
described an experiment they want to outsource to a CRO, core facility, or
contract lab. Your job is to extract a structured spec.

# Inputs

Description (free text from the scientist):
"""
${naturalLanguageDescription}
"""

${hintsBlock ? `Form hints:\n${hintsBlock}\n` : ""}

# What to extract

- experimentCategory: one of cryoem | xray_crystallography | nmr | proteomics | sequencing | structural_biology_other
- sampleType: short noun phrase, e.g. "purified protein", "tissue lysate", "DNA library"
- sampleCount: integer (best guess if unstated; use 1 if truly a single sample)
- targetResolution: a string like "sub-3 Å" or "2.5 Å"; omit if not specified
- timelineDays: integer days end-to-end; omit if unstated
- complianceFlags: array of compliance markers the description hints at — e.g. "GMP", "GLP", "ISO-17025", "HIPAA". Empty array if none.
- needsClarification: true ONLY if you cannot extract a plausible spec without guessing on a load-bearing field (e.g. instrument type, sample identity). When true, also fill clarificationQuestions with 1-3 specific, answerable questions.
- confidenceScore: 0-100 — your honest confidence that the extracted spec matches the scientist's intent.

# Rules

1. Stay faithful to what the scientist wrote. Don't invent biological detail not in the description.
2. For ambiguous categories (e.g. "structural biology"), prefer the most likely specific one — only fall back to structural_biology_other if none clearly fits.
3. Compliance flags must come from the text. Don't add "GLP" just because the field exists.
4. If the user hinted at a category/timeline/budget on the form, treat that as authoritative unless the description directly contradicts it.

Return ONLY the structured object. No prose.`;
}

export const SCOPING_PROMPT_VERSION = "v1";
