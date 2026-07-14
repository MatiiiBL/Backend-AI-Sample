// Langfuse client. Every LLM call in `lib/ai/` records a trace through this
// instance — model name, token counts, latency, structured metadata.
// IMPORTANT: never pass sample/sequence/PII content as metadata. IDs only.

import { Langfuse } from "langfuse";

import { env } from "@/lib/env";

// Single shared client. Module-scope so each Server Action / agent run hits
// the same connection pool. Fine for serverless — Langfuse client handles
// batching + flush internally.
export const langfuse = new Langfuse({
	publicKey: env.LANGFUSE_PUBLIC_KEY,
	secretKey: env.LANGFUSE_SECRET_KEY,
	baseUrl: env.LANGFUSE_HOST,
});

interface TraceArgs {
	name: string; // Stable identifier — e.g. "scoping.extract".
	userId?: string; // For user-scoped analytics in Langfuse UI.
	organizationId?: string; // Required for multi-tenant filtering.
	metadata?: Record<string, string | number | boolean>;
}

/**
 * Open a Langfuse trace, run `fn`, attach inputs/outputs, and flush. Wrap any
 * LLM call (or multi-step agent) with this so it shows up in the Langfuse UI.
 *
 * Usage:
 *   const result = await withTrace({ name: "scoping.extract", organizationId }, async (trace) => {
 *     trace.update({ input: { description } });
 *     const spec = await generateObject(...);
 *     trace.update({ output: spec });
 *     return spec;
 *   });
 */
export async function withTrace<T>(
	args: TraceArgs,
	fn: (trace: ReturnType<typeof langfuse.trace>) => Promise<T>,
): Promise<T> {
	const trace = langfuse.trace({
		name: args.name,
		userId: args.userId,
		metadata: { organizationId: args.organizationId, ...args.metadata },
	});

	try {
		return await fn(trace);
	} catch (err) {
		trace.update({ output: { error: String(err) } });
		throw err;
	} finally {
		// Best-effort: don't block the response on Langfuse network roundtrips.
		// Failures here are non-fatal to the user.
		await langfuse.flushAsync().catch(() => undefined);
	}
}
