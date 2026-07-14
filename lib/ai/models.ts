// All model IDs live here. Never hardcode strings like "claude-sonnet-4-6"
// elsewhere in the codebase — import from this module instead. Swapping a
// model becomes a single-line change with a typed identifier the compiler
// can verify everywhere it's used.

export const MODELS = {
	// Default for tool-using multi-step agents (Phase 4 sourcing, Phase 5 RFQ).
	SONNET: "claude-sonnet-4-6",
	// Fast extraction and classification — what we use for spec scoping.
	HAIKU: "claude-haiku-4-5-20251001",
	// Reserved for planner/critic in complex orchestration (later phases).
	OPUS: "claude-opus-4-7",
} as const;

export type ModelId = (typeof MODELS)[keyof typeof MODELS];

// Map task → model. Lets us swap a single agent's model without grepping.
// Add a new entry whenever a new agent ships.
export const TASK_MODELS = {
	scoping: MODELS.HAIKU, // structured extraction; speed matters more than depth
	rfqRouting: MODELS.HAIKU, // classification: which providers fit
	rfqDraft: MODELS.SONNET, // outbound email tone matters
	quoteParse: MODELS.HAIKU, // extracting line items from email
	statusParse: MODELS.HAIKU, // execution status updates from provider emails
	provider_sourcing: MODELS.SONNET, // multi-step agent with tool use
} as const;

export type TaskName = keyof typeof TASK_MODELS;
