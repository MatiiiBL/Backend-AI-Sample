// Tool: sendRfq — audit-logs the intent, sends the email via Resend, then
// creates/updates the EmailThread row. Phase 5 calls this directly from a
// Server Action; later phases can hand the same tool object to the Claude
// Agent SDK for fully-autonomous send flows behind extra safety rails.
//
// Invariant (CLAUDE.md rule 8): audit log MUST be written BEFORE the side
// effect (Resend call). If Resend fails, the audit record still proves we
// intended to send; the recipient row's status stays as `pending` so a retry
// won't double-send the same content.

import { z } from "zod/v4";

import { writeAuditLog } from "@/lib/db/queries/audit";
import { upsertEmailThread } from "@/lib/db/queries/email";
import { markRecipientSent } from "@/lib/db/queries/rfq";
import { sendEmail } from "@/lib/integrations/resend/client";

export const sendRfqInputSchema = z.object({
	organizationId: z.string(),
	rfqId: z.string().uuid(),
	recipientId: z.string().uuid(),
	providerId: z.string().uuid(),
	requestId: z.string().uuid(),
	actorId: z.string(),
	actorType: z.enum(["user", "agent", "system"]),
	to: z.string().email(),
	subject: z.string().min(1),
	bodyMarkdown: z.string().min(1),
	replyTo: z.string().email().optional(),
});

export const sendRfqOutputSchema = z.object({
	ok: z.boolean(),
	messageId: z.string().optional(),
	error: z.string().optional(),
});

export type SendRfqInput = z.infer<typeof sendRfqInputSchema>;
export type SendRfqOutput = z.infer<typeof sendRfqOutputSchema>;

export const sendRfqTool = {
	name: "sendRfq",
	description:
		"Audit-logs, sends a single outbound RFQ email via Resend, then upserts the EmailThread metadata. Returns the message id or an error string.",
	inputSchema: sendRfqInputSchema,
	outputSchema: sendRfqOutputSchema,
	handler: async (input: SendRfqInput): Promise<SendRfqOutput> => {
		// 1. Audit log BEFORE the side effect. Per CLAUDE.md rule 8 — we'd
		//    rather have an audit trail with no email than the reverse.
		await writeAuditLog({
			organizationId: input.organizationId,
			actorType: input.actorType,
			actorId: input.actorId,
			action: "rfq.sent",
			entityType: "rfq_recipient",
			entityId: input.recipientId,
			metadata: {
				rfqId: input.rfqId,
				providerId: input.providerId,
				requestId: input.requestId,
				subjectLength: input.subject.length,
				bodyLength: input.bodyMarkdown.length,
			},
		});

		// 2. Send the email.
		const result = await sendEmail({
			to: input.to,
			subject: input.subject,
			bodyMarkdown: input.bodyMarkdown,
			replyTo: input.replyTo,
		});

		if (!result.ok) {
			return { ok: false, error: result.error };
		}

		// 3. Mark recipient sent + create the thread record so inbound replies
		//    in Phase 6 can be correlated to this RFQ.
		await markRecipientSent(input.recipientId, input.organizationId);
		await upsertEmailThread({
			organizationId: input.organizationId,
			threadKey: `rfq-${input.rfqId}-${input.providerId}`,
			subject: input.subject,
			direction: "outbound",
			requestId: input.requestId,
			providerId: input.providerId,
		});

		return { ok: true, messageId: result.messageId };
	},
} as const;
