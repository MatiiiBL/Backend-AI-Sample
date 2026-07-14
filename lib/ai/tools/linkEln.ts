// Tool: linkEln — writes the result artifacts into an ELN target (notebook /
// folder / entry). Used by Phase 8's HITL gate 3.
//
// v1 (this file): STUBBED. The handler validates inputs, logs intent via
// Langfuse, returns a plausible-but-fake `elnExperimentId`. Schema + signature
// are locked so wiring up the real Benchling MCP later is a single-file swap
// of the handler body — no callers change.
//
// Invariant (CLAUDE.md rule 8): the Server Action that calls this tool MUST
// write an audit log BEFORE invoking the handler. We don't log inside the
// tool because the same tool may run from multiple call sites with different
// actor types.

import { randomUUID } from "node:crypto";

import { z } from "zod/v4";

import { withTrace } from "@/lib/ai/tracing";

export const linkElnInputSchema = z.object({
	organizationId: z.string(),
	requestId: z.string().uuid(),
	userId: z.string(),
	elnSystem: z.enum(["benchling", "latch", "custom"]),
	// Existing experiment ID on the ELN side. Optional because some systems
	// (custom / Latch) may not surface an ID — we fall back to folderPath.
	elnExperimentId: z.string().min(1).optional(),
	elnFolderPath: z.string().min(1).optional(),
	artifactIds: z.array(z.string().uuid()).min(1),
});

export const linkElnOutputSchema = z.object({
	ok: z.boolean(),
	elnExperimentId: z.string().optional(),
	elnEntryUrl: z.string().optional(),
	error: z.string().optional(),
});

export type LinkElnInput = z.infer<typeof linkElnInputSchema>;
export type LinkElnOutput = z.infer<typeof linkElnOutputSchema>;

export const linkElnTool = {
	name: "linkEln",
	description:
		"Writes registered result artifacts into the selected ELN target (notebook / folder / experiment). v1 is stubbed — real Benchling MCP integration ships when sandbox credentials are available.",
	inputSchema: linkElnInputSchema,
	outputSchema: linkElnOutputSchema,
	handler: async (input: LinkElnInput): Promise<LinkElnOutput> => {
		// Trace the intent through Langfuse so call sites + counts are visible
		// even while the handler is stubbed. When the real MCP call lands here,
		// the same trace shows the actual ELN response.
		return withTrace(
			{
				name: "eln.link",
				userId: input.userId,
				organizationId: input.organizationId,
				metadata: {
					requestId: input.requestId,
					elnSystem: input.elnSystem,
					hasExperimentId: Boolean(input.elnExperimentId),
					hasFolderPath: Boolean(input.elnFolderPath),
					artifactCount: input.artifactIds.length,
					// `mode: stubbed` lets us filter these out in dashboards once
					// the real wiring ships and starts producing live spans.
					mode: "stubbed",
				},
			},
			async (trace) => {
				trace.update({
					input: {
						elnSystem: input.elnSystem,
						artifactCount: input.artifactIds.length,
					},
				});

				if (!input.elnExperimentId && !input.elnFolderPath) {
					trace.update({ output: { ok: false, error: "missing-target" } });
					return { ok: false, error: "Must provide elnExperimentId or elnFolderPath" };
				}

				// STUB: pretend the MCP call succeeded. Return an ID the caller can
				// persist so the close-out screen has something to display.
				const stubExperimentId = input.elnExperimentId ?? `forva-stub-${randomUUID().slice(0, 8)}`;

				trace.update({
					output: {
						ok: true,
						elnExperimentId: stubExperimentId,
					},
				});

				return { ok: true, elnExperimentId: stubExperimentId };
			},
		);
	},
};
