// RFQ prompt v1 — drafts one personalized outbound email for a single provider.
// Caller invokes this once per shortlisted provider, so each email mentions
// that provider's specific instrument and capability where known.
//
// VERSIONING: never edit a shipped prompt in place. Fork to .v2.ts when iterating.

export interface RfqPromptInput {
	// Inferred from Phase 3 scoping.
	spec: {
		experimentCategory: string;
		sampleType: string;
		sampleCount: number;
		targetResolution?: string;
		timelineDays?: number;
		budgetUsd?: number;
		complianceFlags: string[];
	};
	// Single provider being addressed.
	provider: {
		name: string;
		instrument?: string | null;
		typicalLeadTimeDays?: number | null;
		notes?: string | null;
	};
	// Sender attribution.
	sender: {
		orgName: string;
		userName: string;
		userEmail: string;
	};
	// When does the scientist need replies by? Used to set a soft deadline in
	// the email body.
	replyDeadline: Date;
}

export function buildRfqPrompt(input: RfqPromptInput): string {
	const { spec, provider, sender, replyDeadline } = input;
	const deadlineStr = replyDeadline.toLocaleDateString("en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
	});

	return `You are Forva's outreach agent. Draft a SHORT, professional outbound
email requesting a quote from the provider below for a single experiment.

# Sender

- Org: ${sender.orgName}
- From: ${sender.userName} <${sender.userEmail}>

# Recipient provider

- Name: ${provider.name}
${provider.instrument ? `- Instrument we'd target: ${provider.instrument}` : ""}
${provider.typicalLeadTimeDays ? `- Their typical lead time: ${provider.typicalLeadTimeDays} days` : ""}
${provider.notes ? `- Notes from our catalog: ${provider.notes}` : ""}

# Experiment to scope

- Category: ${spec.experimentCategory}
- Sample type: ${spec.sampleType}
- Sample count: ${spec.sampleCount}
- Target resolution: ${spec.targetResolution ?? "unspecified — leave open"}
- Timeline (days): ${spec.timelineDays ?? "unspecified — ask their availability"}
- Budget envelope (USD): ${spec.budgetUsd ?? "ask for an itemized estimate"}
- Compliance: ${spec.complianceFlags.length ? spec.complianceFlags.join(", ") : "none flagged"}

# Output requirements

Return a JSON object with two fields:

- \`subject\`: ≤ 80 chars. Concrete; mentions the technique and sample count if relevant. No emoji, no salesy language. Example: "CryoEM quote — 5 protein samples, sub-3 Å target".

- \`bodyMarkdown\`: 80–180 words of plain markdown. Structure:
    1. Single-sentence greeting + context (one sentence on what we're scoping, why we're reaching out specifically to them — reference their instrument or capability if we have it).
    2. Spec block — 4-6 bullet points covering category, sample type / count, target resolution, timeline, budget envelope, compliance if any. Numbers only, no fluff.
    3. Three explicit asks: itemized cost breakdown, lead time from sample receipt, MTA / paperwork status.
    4. Deadline line: "Replies by ${deadlineStr} would be ideal."
    5. Sign-off using sender name + org.

# Rules

1. Never invent capabilities (e.g., don't claim they have an instrument unless it's in the recipient data above).
2. Don't promise budget figures we haven't decided. If \`budgetUsd\` is unspecified, ask for an estimate rather than naming a number.
3. Plain American English; no jargon padding ("Per our last", "Hope this finds you well"). CROs skim — make every line work.
4. No HTML. Markdown only.
5. Do not include a "PS:" line or any tracking-link junk.`;
}

export const RFQ_PROMPT_VERSION = "v1";
