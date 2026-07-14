// Per-agent spend caps in USD. Enforced by checking token usage against these
// after each LLM call. A budget overrun aborts the run and surfaces to the user.
//
// Sized for Claude pricing as of writing — Haiku ~$1/MTok in, $5/MTok out;
// Sonnet ~$3/MTok in, $15/MTok out. Bump these as workflows complexify.

export const BUDGETS = {
	scoping: 0.05, // ~5K input + 1K output tokens of Haiku
	rfqRouting: 0.1, // small classification, light tool use
	rfqDraft: 0.25, // one Sonnet draft per provider in shortlist
	provider_sourcing: 0.5, // multi-step agent, modest tool use
	quoteParse: 0.05, // single-shot Haiku extraction per email
	fullCycle: 2.0, // end-to-end soft cap (scope → source → book → ingest)
} as const;

export type BudgetName = keyof typeof BUDGETS;

// Convenience: gate a call by remaining budget. Throws on overrun so callers
// can let it bubble up to the Server Action error boundary or Inngest retry.
export function assertBudget(name: BudgetName, spentUsd: number): void {
	const cap = BUDGETS[name];
	if (spentUsd > cap) {
		throw new Error(
			`Budget exceeded for "${name}": spent $${spentUsd.toFixed(4)} > cap $${cap.toFixed(2)}.`,
		);
	}
}
