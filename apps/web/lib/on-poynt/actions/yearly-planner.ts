"use server";

import { streamYearlyPlan } from "@poynt/on-poynt-api/lib/yearly-planner";
import {
  type YearlyPlanStream,
  type YearlyPlannerRequest,
  yearlyPlannerRequestSchema,
} from "@poynt/on-poynt-validators";
import { requireToolSession, streamAndSave } from "./stream-and-save";

/**
 * Server action: streamer et årshjul som en RSC streamable value og lagrer det
 * ferdige årshjulet på serveren (se `streamAndSave`).
 */
export async function yearlyPlannerStreamAction(input: YearlyPlannerRequest) {
  const { userId, workspaceId } = await requireToolSession();

  const parsed = yearlyPlannerRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error("Manglende eller ugyldige felt");
  }

  const { partialOutputStream } = await streamYearlyPlan({
    userId,
    input: parsed.data,
  });

  return streamAndSave<YearlyPlanStream>({
    partialOutputStream,
    workspaceId,
    toolId: "yearly-planner",
    title: "Årshjul",
    inputs: parsed.data,
    buildResult: (data) => ({ plan: data }),
  });
}
