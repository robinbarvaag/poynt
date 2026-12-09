import { TierGate } from "@/components/on-poynt/tier-gate";
import { requireFeature } from "@/lib/features/server";
import { createServerCaller } from "@/lib/on-poynt/trpc-server";
import { DeclineGeneratorClient } from "./decline-generator-client";

interface SavedResult {
  id: string;
  text: string;
  title: string | null;
  createdAt: Date;
}

export default async function DeclineGeneratorPage() {
  await requireFeature("siNeiMedStil");
  const trpc = await createServerCaller();

  // Server-side data fetching
  let initialSavedResult: SavedResult | null = null;

  try {
    const saved = await trpc.toolResult.list({
      toolId: "decline-generator",
      limit: 1,
    });

    const firstResult = saved[0];
    if (firstResult?.result) {
      const resultData = firstResult.result as { text?: string };
      if (resultData.text) {
        initialSavedResult = {
          id: firstResult.id,
          text: resultData.text,
          title: firstResult.title,
          createdAt: new Date(firstResult.createdAt),
        };
      }
    }
  } catch (error) {
    console.error("Could not fetch saved results:", error);
  }

  return (
    <TierGate>
      <DeclineGeneratorClient initialSavedResult={initialSavedResult} />
    </TierGate>
  );
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
