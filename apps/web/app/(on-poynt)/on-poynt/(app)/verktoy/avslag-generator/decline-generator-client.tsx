"use client";

import { DeclineForm } from "@/components/decline-generator/decline-form";
import { DeclineResult } from "@/components/decline-generator/decline-result";
import { trpc } from "@/lib/on-poynt/trpc";
import {
  type DeclineRequest,
  situationTypeLabels,
} from "@poynt/on-poynt-validators";
import { Card, CardContent, PageHeader, PageShell, toast } from "@poynt/ui";
import { useState } from "react";

interface SavedResult {
  id: string;
  text: string;
  title: string | null;
  createdAt: Date;
}

interface DeclineGeneratorClientProps {
  initialSavedResult: SavedResult | null;
}

export function DeclineGeneratorClient({
  initialSavedResult,
}: DeclineGeneratorClientProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | null>(
    initialSavedResult?.text ?? null
  );
  const [savedResult, setSavedResult] = useState<SavedResult | null>(
    initialSavedResult
  );

  async function handleSubmit(data: DeclineRequest) {
    setIsLoading(true);
    setResult(null);

    try {
      const response = await trpc.ai.decline.mutate(data);

      if (!response.success || response.error) {
        toast.error(response.error || "Noe gikk galt");
      } else if (response.result) {
        setResult(response.result);

        // Save result to database
        try {
          const saved = await trpc.toolResult.save.mutate({
            toolId: "decline-generator",
            // Uten valgt type finner AI-en den selv — da er det ingen etikett.
            title: data.situationType
              ? `Avslag: ${situationTypeLabels[data.situationType]}`
              : "Avslag",
            inputs: data as Record<string, unknown>,
            result: { text: response.result },
          });
          if (saved) {
            setSavedResult({
              id: saved.id,
              text: response.result,
              title: saved.title,
              createdAt: new Date(saved.createdAt),
            });
          }
        } catch (saveError) {
          console.error("Could not save result:", saveError);
        }
      }
    } catch (error) {
      console.error("tRPC error:", error);
      toast.error("Kunne ikke koble til serveren. Prøv igjen.");
    }

    setIsLoading(false);
  }

  return (
    <PageShell>
      <PageHeader
        title="Si nei med stil"
        description="Lim inn forespørselen, så får du tre høflige måter å takke nei på — tilpasset situasjonen og klare til å sende."
      />

      {/* Skjemaet bor i et kort — samme oppsett som «Svar på henvendelser». */}
      <Card>
        <CardContent>
          <DeclineForm onSubmit={handleSubmit} isLoading={isLoading} />
        </CardContent>
      </Card>

      {result && (
        // Samme rolige resultat-inntoning som de andre AI-verktøyene
        // (markedsplan/kanalveileder), her som ren CSS.
        <div
          key={result}
          className="motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:animate-in motion-safe:duration-300 motion-safe:ease-soft"
        >
          <DeclineResult
            mode="result"
            result={result}
            toolResultId={savedResult?.id}
          />
        </div>
      )}
    </PageShell>
  );
}
