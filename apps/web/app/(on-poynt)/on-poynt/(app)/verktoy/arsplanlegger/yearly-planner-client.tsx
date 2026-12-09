"use client";

import {
  ToolIntro,
  type ToolIntroStep,
} from "@/components/on-poynt/tool-intro";
import {
  type ReadinessField,
  ToolReadiness,
} from "@/components/on-poynt/tool-readiness";
import { PlannerForm } from "@/components/yearly-planner/planner-form";
import { PlannerResult } from "@/components/yearly-planner/planner-result";
import { stepFade } from "@/lib/motion-variants";
import { yearlyPlannerStreamAction } from "@/lib/on-poynt/actions/yearly-planner";
import { useToolStream } from "@/lib/on-poynt/use-tool-stream";
import {
  type YearlyPlan,
  type YearlyPlanStream,
  type YearlyPlannerRequest,
  audienceLabels,
} from "@poynt/on-poynt-validators";
import { Button, PageShell, toast } from "@poynt/ui";
import { Icon } from "@poynt/ui/icons";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useState } from "react";

const YEAR_STEPS: ToolIntroStep[] = [
  {
    icon: "calendar-days",
    title: "12 måneder, måned for måned",
    description: "En innholdsplan fra denne måneden og et år fram.",
  },
  {
    icon: "target",
    title: "Tilpasset bransje og sesong",
    description: "Forslag som treffer kundene dine når det er relevant.",
  },
  {
    icon: "layers",
    title: "Kanalene du velger",
    description: "Vi planlegger for kanalene og frekvensen som passer deg.",
  },
  {
    icon: "download",
    title: "Rett i kalenderen",
    description: "Eksporter hele årshjulet til kalenderen din.",
  },
];

interface SavedPlan {
  id: string;
  plan: YearlyPlan;
  createdAt: Date;
}

type ViewState = "intro" | "form" | "result";

type AudienceType = "b2b" | "b2c" | "both";

interface Industry {
  id: string;
  name: string;
  icon: string | null;
  isActive: boolean;
}

interface CalendarFeed {
  feedUrl: string;
  webcalUrl: string;
}

interface BusinessIdentity {
  name: string;
  logoUrl: string | null;
}

interface YearlyPlannerClientProps {
  initialSavedPlan: SavedPlan | null;
  industries: Industry[];
  initialIndustry: string | null;
  initialAudience: AudienceType | null;
  initialChannels: YearlyPlannerRequest["channels"];
  calendarFeed: CalendarFeed | null;
  business: BusinessIdentity;
}

export function YearlyPlannerClient({
  initialSavedPlan,
  industries,
  initialIndustry,
  initialAudience,
  initialChannels,
  calendarFeed,
  business,
}: YearlyPlannerClientProps) {
  // Har brukeren et lagret årshjul lander vi rett på det (kalenderen) — ingen
  // mellomside. Førstegangsbrukere får intro-en.
  const [view, setView] = useState<ViewState>(
    initialSavedPlan ? "result" : "intro"
  );
  // Det lagrede årshjulet vises direkte (ikke streaming-resultatet).
  // null = vis det som streames akkurat nå.
  const [shownSavedPlan, setShownSavedPlan] = useState<YearlyPlan | null>(
    initialSavedPlan?.plan ?? null
  );

  // Streaming-generering via server action + RSC streamable value.
  const { generate, result, isPending } = useToolStream<
    YearlyPlannerRequest,
    YearlyPlanStream
  >({
    action: yearlyPlannerStreamAction,
    onError: () => {
      toast.error("Kunne ikke generere årshjul. Prøv igjen.");
      setView("intro");
    },
  });

  async function handleSubmit(data: YearlyPlannerRequest) {
    setShownSavedPlan(null);
    setView("result");
    await generate(data);
  }

  // «Lag nytt årshjul» åpner skjemaet, men det gamle årshjulet beholdes til et
  // nytt faktisk lages — så «Avbryt» kan gå tilbake til det.
  function handleReset() {
    setView("form");
  }

  const hasPlan = Boolean(shownSavedPlan ?? result);

  function startForm() {
    setView("form");
  }

  // Profil-først: bransje + målgruppe kommer fra bedriftsprofilen. Mangler de,
  // steres brukeren til å fullføre profilen først — lik logikk som de andre.
  const readinessFields: ReadinessField[] = [
    { label: "Bransje", value: initialIndustry },
    {
      label: "Målgruppe",
      value: initialAudience ? audienceLabels[initialAudience] : null,
    },
  ];
  const missingFields = readinessFields
    .filter((f) => !f.value)
    .map((f) => f.label);
  const isComplete = missingFields.length === 0;

  return (
    <PageShell>
      <AnimatePresence mode="wait">
        {view === "intro" && (
          <motion.div
            key="intro"
            variants={stepFade}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <ToolIntro
              icon="calendar-days"
              title="Lag årshjulet ditt"
              description="Få en innholdsplan for de neste 12 månedene, tilpasset bransjen din og sesongene. Velg kanaler og frekvens, så setter vi den sammen måned for måned."
              steps={YEAR_STEPS}
              footnote="Ca. 2 minutter • 12 måneder fra denne måneden"
            >
              <ToolReadiness
                fields={readinessFields}
                description={
                  isComplete
                    ? "Grunnlaget er på plass. Vi tar deg gjennom kanaler og frekvens før årshjulet lages."
                    : `Fyll inn det som mangler (${missingFields.join(", ")}), så blir årshjulet mer treffsikkert.`
                }
              >
                {isComplete ? (
                  <Button onClick={startForm} className="gap-2">
                    <Icon name="calendar-days" className="size-4" />
                    Lag mitt årshjul
                  </Button>
                ) : (
                  <>
                    <Button asChild className="gap-2">
                      <Link href="/on-poynt/bedrifter">
                        <Icon name="building-2" className="size-4" />
                        Fullfør bedriftsprofilen
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      onClick={startForm}
                      className="gap-2"
                    >
                      Lag det likevel
                    </Button>
                  </>
                )}
              </ToolReadiness>
            </ToolIntro>
          </motion.div>
        )}

        {view === "form" && (
          <motion.div
            key="form"
            variants={stepFade}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <PlannerForm
              onSubmit={handleSubmit}
              isLoading={isPending}
              industries={industries}
              initialIndustry={initialIndustry}
              initialAudience={initialAudience}
              initialChannels={initialChannels}
              onCancel={hasPlan ? () => setView("result") : undefined}
            />
          </motion.div>
        )}

        {view === "result" && (
          <motion.div
            key="result"
            variants={stepFade}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <PlannerResult
              plan={shownSavedPlan ?? result ?? undefined}
              onReset={handleReset}
              isStreaming={!shownSavedPlan && isPending}
              calendarFeed={calendarFeed}
              business={business}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
