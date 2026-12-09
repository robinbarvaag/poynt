"use server";

import { streamMarketingPlan } from "@poynt/on-poynt-api/lib/marketing-plan";
import { and, db, eq, inArray } from "@poynt/on-poynt-db";
import { onPoyntTask } from "@poynt/on-poynt-db/schema";
import {
  type MarketingPlanRequest,
  type MarketingPlanStream,
  marketingPlanRequestSchema,
} from "@poynt/on-poynt-validators";
import type { DeepPartial } from "ai";
import { requireToolSession, streamAndSave } from "./stream-and-save";

/** Kilden fase-oppgavene (utrullingsplanen) lagres under. */
const TIMELINE_SOURCE = "marketing-plan-timeline";

/**
 * En ny plan erstatter oppgavene fra den forrige: «Kom i gang»-punktene blir
 * oppgaver, og fase-oppgavene fra forrige plan ryddes bort (ellers ble de
 * liggende på dashbordet, og en ny fase med samme navn sto feilaktig som «Lagt
 * i oppgavene»). Gjøres på serveren sammen med lagringen, så det skjer selv om
 * medlemmet har lukket siden.
 */
async function replacePlanTasks(
  workspaceId: string,
  plan: DeepPartial<MarketingPlanStream>
) {
  const quickWins = (plan.quickWins ?? []).filter(
    (w): w is string => typeof w === "string" && w.length > 0
  );

  await db.transaction(async (tx) => {
    await tx
      .delete(onPoyntTask)
      .where(
        and(
          eq(onPoyntTask.workspaceId, workspaceId),
          inArray(onPoyntTask.source, ["marketing-plan", TIMELINE_SOURCE])
        )
      );
    if (quickWins.length === 0) return;
    await tx.insert(onPoyntTask).values(
      quickWins.map((title, i) => ({
        id: crypto.randomUUID(),
        workspaceId,
        title: title.slice(0, 300),
        source: "marketing-plan",
        category: "Kom i gang",
        sortOrder: i,
      }))
    );
  });
}

/**
 * Server action: streamer en markedsplan som en RSC streamable value og lagrer
 * planen + oppgavene på serveren (se `streamAndSave`).
 */
export async function marketingPlanStreamAction(input: MarketingPlanRequest) {
  const { userId, workspaceId } = await requireToolSession();

  const parsed = marketingPlanRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Manglende eller ugyldige felt");
  }

  const { partialOutputStream } = await streamMarketingPlan({
    userId,
    input: parsed.data,
  });

  return streamAndSave<MarketingPlanStream>({
    partialOutputStream,
    workspaceId,
    toolId: "marketing-plan",
    title: "Markedsplan",
    inputs: parsed.data,
    buildResult: (data) => ({ plan: data }),
    afterSave: (data) => replacePlanTasks(workspaceId, data),
  });
}
