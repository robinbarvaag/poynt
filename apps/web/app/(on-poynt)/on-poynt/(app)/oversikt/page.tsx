import { BrandGlimpseCard } from "@/components/on-poynt/dashboard/brand-glimpse-card";
import { UpcomingPostsCard } from "@/components/on-poynt/dashboard/upcoming-posts-card";
import { TasksCard } from "@/components/on-poynt/tasks/tasks-card";
import { toolboxNavItems } from "@/lib/constants";
import type { FeatureKey } from "@/lib/features/keys";
import { getFeatureFlags } from "@/lib/features/server";
import { getDashboardState } from "@/lib/on-poynt/dashboard-state";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  JourneyPath,
  NextStepHero,
  PageShell,
  ToolboxCard,
} from "@poynt/ui";
import { Icon, type IconName } from "@poynt/ui/icons";

/** Én rolig seksjonsoverskrift — samme stil overalt, så siden ikke spriker. */
function SectionTitle({ children }: { children: string }) {
  return <h2 className="font-heading font-semibold text-xl">{children}</h2>;
}

/** Ett sjekkpunkt i den faste rytmen (rad uten egen ramme — bor i ett kort). */
function RhythmCheck({
  icon,
  title,
  text,
}: {
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon name={icon} className="size-4" />
      </span>
      <div>
        <p className="font-medium text-sm">{title}</p>
        <p className="text-muted-foreground text-sm">{text}</p>
      </div>
    </div>
  );
}

// Forklaringen på hvert verktøy i verktøykassa. Navn, ikon og lenke kommer fra
// menyen (lib/constants), så dashbordet og sidebaren aldri spriker.
const TOOLBOX_COPY: Partial<
  Record<FeatureKey, { whatItDoes: string; whenToUse: string }>
> = {
  siNeiMedStil: {
    whatItDoes:
      "Lag høflige, profesjonelle avslag på forespørsler du ikke rekker.",
    whenToUse: "noen ber om noe du må takke nei til.",
  },
  svarPaHenvendelser: {
    whatItDoes:
      "Få ferdige svar på anmeldelser, klager og kundehenvendelser — i bedriftens stemme.",
    whenToUse: "du har fått en melding du ikke helt vet hva du skal svare på.",
  },
  podcastTilInnhold: {
    whatItDoes:
      "Gjør en podkast-episode om til blogginnlegg, sosiale poster og kapittelmerker.",
    whenToUse: "du har en episode du vil få mer innhold ut av.",
  },
};

export default async function DashboardPage() {
  const features = await getFeatureFlags();
  const { hero, stages, fullySetUp, brandIdentity } =
    await getDashboardState(features);

  const toolbox = toolboxNavItems.flatMap((item) => {
    const copy = item.feature ? TOOLBOX_COPY[item.feature] : undefined;
    return copy && item.feature && features[item.feature]
      ? [{ ...item, ...copy }]
      : [];
  });

  // Kortene i «Din rytme» følger funksjonene de hører til. Oppgavene er
  // alltid med — de kan legges inn for hånd.
  const showUpcomingPosts = features.arshjul;
  const showBrand = features.minBedrift;
  const showRhythm = features.markedsplan || features.arshjul;

  return (
    <PageShell>
      {/* Tilstandsstyrt topp — hvor du er + det ene neste steget */}
      <NextStepHero {...hero} />

      {/* Signaturen: den guidede veien gjennom oppsettet. Når alt er gjort,
          har den gjort jobben sin — da tar rytmen over, og siden blir roligere. */}
      {stages.length > 0 && !fullySetUp && (
        <div data-tour="journey">
          <JourneyPath title="Slik kommer du i gang" stages={stages} />
        </div>
      )}

      {/* Din rytme — det daglige/ukentlige når oppsettet er i gang */}
      <section className="space-y-5">
        <SectionTitle>Din rytme</SectionTitle>
        <div
          className={
            showUpcomingPosts ? "grid gap-6 lg:grid-cols-2" : "grid gap-6"
          }
        >
          <TasksCard
            hasMarketingPlan={features.markedsplan}
            hasYearWheel={features.arshjul}
          />
          {showUpcomingPosts && <UpcomingPostsCard />}
        </div>

        {(showRhythm || showBrand) && (
          <div
            className={
              showRhythm && showBrand
                ? "grid gap-6 lg:grid-cols-2"
                : "grid gap-6"
            }
          >
            {/* Samme Card-komponent som de andre flatene — ett tydelig merket
                kort i stedet for to løse bokser. */}
            {showRhythm && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Din faste rytme</CardTitle>
                  <CardDescription>
                    To faste sjekkpunkter som holder markedsføringen i gang.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <RhythmCheck
                      icon="clock"
                      title="Hver uke"
                      text="Sett av en halvtime til å lage og planlegge ukas innhold."
                    />
                    <RhythmCheck
                      icon="refresh"
                      title="Hvert kvartal"
                      text="Se over markedsplanen og juster kursen etter det som funker."
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Lite glimt av den visuelle merkevaren, med snarvei til boka */}
            {showBrand && <BrandGlimpseCard identity={brandIdentity} />}
          </div>
        )}
      </section>

      {/* Verktøykassa — nyttige verktøy utenom kjernereisen. Kortene følger
          feature-flaggene fra admin («On Poynt-funksjoner»). */}
      {toolbox.length > 0 && (
        <section className="space-y-5">
          <SectionTitle>Verktøykassa</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {toolbox.map((tool) => (
              <ToolboxCard
                key={tool.url}
                name={tool.title}
                whatItDoes={tool.whatItDoes}
                whenToUse={tool.whenToUse}
                icon={tool.icon}
                href={tool.url}
              />
            ))}
          </div>
        </section>
      )}
    </PageShell>
  );
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
