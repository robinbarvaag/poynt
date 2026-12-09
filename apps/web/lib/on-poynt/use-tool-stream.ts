"use client";

import type {
  SavedToolResultRef,
  ToolStreamResponse,
} from "@/lib/on-poynt/actions/stream-and-save";
import { readStreamableValue } from "@ai-sdk/rsc";
import type { DeepPartial } from "ai";
import { useState } from "react";

interface UseToolStreamOptions<TRequest, TResult> {
  /** Server action som strømmer delobjekter og lagrer resultatet selv. */
  action: (input: TRequest) => Promise<ToolStreamResponse<TResult>>;
  /** Kalles ved feil. */
  onError?: () => void;
}

export interface SavedToolResult {
  id: string;
  createdAt: Date;
}

/**
 * Gjenbrukbar STREAMING-generering via server action + RSC streamable value.
 * `result` fylles inn bit for bit mens svaret genereres. Lagringen skjer på
 * SERVEREN (`streamAndSave`) — så et ferdig resultat er tatt vare på selv om
 * siden lastes på nytt underveis. `saved` settes når serveren har lagret.
 */
export function useToolStream<TRequest, TResult>({
  action,
  onError,
}: UseToolStreamOptions<TRequest, TResult>) {
  const [result, setResult] = useState<DeepPartial<TResult> | null>(null);
  const [isPending, setIsPending] = useState(false);
  // Settes når serveren har lagret resultatet. Lar verktøy med fremdrifts-/
  // avhukingstilstand (f.eks. markedsplan) skru på lagring straks planen finnes.
  const [saved, setSaved] = useState<SavedToolResult | null>(null);

  async function generate(request: TRequest) {
    setResult(null);
    setSaved(null);
    setIsPending(true);
    try {
      const response = await action(request);
      for await (const partial of readStreamableValue(response.value)) {
        if (partial != null) setResult(partial);
      }

      let ref: SavedToolResultRef | null | undefined;
      for await (const value of readStreamableValue(response.saved)) {
        ref = value;
      }
      if (ref) setSaved({ id: ref.id, createdAt: new Date(ref.createdAt) });
    } catch (error) {
      console.error("Generation failed:", error);
      onError?.();
    } finally {
      setIsPending(false);
    }
  }

  return { generate, result, isPending, saved };
}
