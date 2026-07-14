// Tool: matchProviders — given an experiment spec, returns candidate providers
// from the global catalog that match the experiment category. Deterministic
// SQL query — no LLM here. The ranking agent calls this to get its candidate
// set, then ranks them.
//
// Shape exposes Zod schemas so the Claude Agent SDK can consume it as a tool
// in later phases. For Phase 4 we invoke the handler directly from server code.

import { eq } from "drizzle-orm";
import { z } from "zod/v4";

import { db } from "@/lib/db";
import { provider, providerCapability } from "@/lib/db/schema";
import { experimentCategoryEnum } from "@/lib/db/schema/enums";

export const matchProvidersInputSchema = z.object({
	experimentCategory: z.enum(experimentCategoryEnum.enumValues),
});

export const matchProvidersOutputSchema = z.object({
	candidates: z.array(
		z.object({
			providerId: z.string().uuid(),
			slug: z.string(),
			name: z.string(),
			providerType: z.string(),
			locationCity: z.string().nullable(),
			locationCountry: z.string().nullable(),
			onTimeDeliveryRate: z.number().nullable(),
			capability: z.object({
				instrument: z.string().nullable(),
				maxResolution: z.string().nullable(),
				typicalLeadTimeDays: z.number().nullable(),
				priceBenchmarkUsd: z.number().nullable(),
				notes: z.string().nullable(),
			}),
		}),
	),
});

export type MatchProvidersInput = z.infer<typeof matchProvidersInputSchema>;
export type MatchProvidersOutput = z.infer<typeof matchProvidersOutputSchema>;

export const matchProvidersTool = {
	name: "matchProviders",
	description:
		"Returns active providers whose capability set includes the given experiment category, with per-capability lead time, price benchmark, and instrument.",
	inputSchema: matchProvidersInputSchema,
	outputSchema: matchProvidersOutputSchema,
	handler: async (input: MatchProvidersInput): Promise<MatchProvidersOutput> => {
		const rows = await db
			.select({
				providerId: provider.id,
				slug: provider.slug,
				name: provider.name,
				providerType: provider.providerType,
				locationCity: provider.locationCity,
				locationCountry: provider.locationCountry,
				onTimeDeliveryRate: provider.onTimeDeliveryRate,
				isActive: provider.isActive,
				capInstrument: providerCapability.instrument,
				capMaxResolution: providerCapability.maxResolution,
				capLeadTimeDays: providerCapability.typicalLeadTimeDays,
				capPriceBenchmarkUsd: providerCapability.priceBenchmarkUsd,
				capNotes: providerCapability.notes,
			})
			.from(providerCapability)
			.innerJoin(provider, eq(provider.id, providerCapability.providerId))
			.where(eq(providerCapability.experimentCategory, input.experimentCategory));

		return {
			candidates: rows
				.filter((r) => r.isActive)
				.map((r) => ({
					providerId: r.providerId,
					slug: r.slug,
					name: r.name,
					providerType: r.providerType,
					locationCity: r.locationCity,
					locationCountry: r.locationCountry,
					onTimeDeliveryRate: r.onTimeDeliveryRate ? Number(r.onTimeDeliveryRate) : null,
					capability: {
						instrument: r.capInstrument,
						maxResolution: r.capMaxResolution,
						typicalLeadTimeDays: r.capLeadTimeDays,
						priceBenchmarkUsd: r.capPriceBenchmarkUsd ? Number(r.capPriceBenchmarkUsd) : null,
						notes: r.capNotes,
					},
				})),
		};
	},
} as const;
