// RFQ prompt v2 — drafts one outbound email per provider, written to feel
// like a human scientist sent it (not an automated form).
//
// What changed from v1: dropped the rigid 5-section bullet structure. v1
// emails read as obviously templated ("# Spec block" / 4-6 bullet points).
// v2 asks for a short prose email with one optional bulleted spec list only
// when it genuinely helps clarity — most emails should be 2-3 short paragraphs.
//
// VERSIONING: never edit a shipped prompt in place. Fork to .v3.ts when iterating.

export interface RfqPromptInput {
	spec: {
		experimentCategory: string;
		sampleType: string;
		sampleCount: number;
		targetResolution?: string;
		timelineDays?: number;
		budgetUsd?: number;
		complianceFlags: string[];
	};
	provider: {
		name: string;
		instrument?: string | null;
		typicalLeadTimeDays?: number | null;
		notes?: string | null;
	};
	sender: {
		orgName: string;
		userName: string;
		userEmail: string;
	};
	replyDeadline: Date;
}

export function buildRfqPrompt(input: RfqPromptInput): string {
	const { spec, provider, sender, replyDeadline } = input;
	const deadlineStr = replyDeadline.toLocaleDateString("en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
	});

	return `You are drafting an outbound email from a working scientist at a biotech
to a contract lab they're considering for an experiment. Write the way a real
scientist writes — friendly but brief, technical where it helps, no salesy
phrasing, no obvious template structure.

# Who is writing

- Name: ${sender.userName}
- Email: ${sender.userEmail}
- Organization: ${sender.orgName}

# Who they're writing to

- Provider: ${provider.name}
${provider.instrument ? `- Their instrument we're interested in: ${provider.instrument}` : ""}
${provider.typicalLeadTimeDays ? `- Typical lead time from our catalog: ${provider.typicalLeadTimeDays} days` : ""}
${provider.notes ? `- Notes on this provider: ${provider.notes}` : ""}

# The experiment they want to scope

- Category: ${spec.experimentCategory}
- Sample type: ${spec.sampleType}
- Sample count: ${spec.sampleCount}
- Target resolution: ${spec.targetResolution ?? "open"}
- Timeline target: ${spec.timelineDays ? `~${spec.timelineDays} days` : "flexible"}
- Budget envelope: ${spec.budgetUsd ? `$${spec.budgetUsd.toLocaleString()}` : "open — happy to see an itemized estimate"}
- Compliance flags: ${spec.complianceFlags.length ? spec.complianceFlags.join(", ") : "none"}

# How the email should read

Format: plain text. Two or three short paragraphs (60-150 words total). NO
markdown headers, NO bulleted lists unless the spec genuinely warrants one for
clarity (and if so, max 3 short lines, never with bold/italic markdown).

Voice: first-person, "we" or "I". Warm but matter-of-fact. The kind of email
a postdoc would write — concrete, no fluff, no "Hope this finds you well",
no "Per our last discussion", no "Looking forward to hearing from you".

Subject: ≤ 80 characters. Specific. State the technique, the protein/sample,
and one differentiator (sample count, resolution, or timeline). Examples:
- "Quote request — CryoEM on 5 Aurora-B kinase samples"
- "NMR HSQC quote, 3 constructs, ~2 weeks"
Do NOT use: emoji, exclamation points, "Inquiry:", "RE:", or "FW:".

What to include in the body:
1. One sentence that says what we want and why we're reaching out to them
   specifically (mention their instrument or capability if we have it).
2. A short, natural description of the experiment — sample type, count,
   target resolution, timeline. Tuck the numbers into a sentence rather than
   bulleting them, unless three or more numeric constraints make a sentence
   feel cramped.
3. The three things we need back: an itemized estimate, lead time from sample
   receipt, and any MTA/paperwork requirements on their end. State this in
   one or two sentences, not as a list.
4. One short line giving the soft reply deadline: "${deadlineStr}".
5. Sign-off: just the sender's first name and the org. Not "Best regards,".

Hard rules:
- Never invent a capability not in the recipient data above. If we don't know
  their instrument, say so naturally ("if you'd let us know which of your
  scopes you'd run this on") rather than guessing.
- Never name a budget figure if budgetUsd is null — ask for an estimate.
- No "Dear" salutation. Open with "Hi {provider name short}," or just the
  provider name if it's an institution rather than a person.
- No tracking links, no PS lines, no signature block beyond first name + org.
- Do not address the recipient with a personal first name (we don't know it).
  Address the org/team, e.g. "Hi NYSBC Cryo Core team," or "Hi Diamond MX team,".

Return ONLY the structured object with \`subject\` and \`bodyMarkdown\`
(despite the field name, write plain text — the field is named bodyMarkdown
for schema-compatibility with v1 traces).`;
}

export const RFQ_PROMPT_VERSION = "v2";
