import {
  type YearlyPlanStream,
  type YearlyPlannerRequest,
  audienceLabels,
  contentToneLabels,
  frequencyLabels,
  publishChannelLabels,
  rollingPlanMonths,
  yearlyPlanStreamSchema,
} from "@poynt/on-poynt-validators";
import { type DeepPartial, Output, streamText } from "ai";
import { flagshipModel } from "./models";
import { getWorkspaceProfileBlock } from "./profile-context";
import { resolveSystemPrompt } from "./prompt-template";

/**
 * Streamer et årshjul via det stabile `streamText` + `Output.object`-API-et.
 * Returnerer `partialOutputStream` (progressive delobjekter) og `output` (det
 * ferdige, validerte objektet). Server-actionen pakker dette i en streamable
 * value til klienten.
 *
 * «Felles hjerne»: beriker prompten med bedriftsprofilen i tillegg til
 * skjema-svarene.
 */
export async function streamYearlyPlan({
  userId,
  input,
}: {
  userId: string;
  input: YearlyPlannerRequest;
}): Promise<{
  partialOutputStream: AsyncIterable<DeepPartial<YearlyPlanStream>>;
  output: PromiseLike<YearlyPlanStream>;
}> {
  const {
    industry,
    channels,
    frequency,
    audience,
    tone,
    importantDates,
    focusTopics,
  } = input;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1; // 1-12
  const monthNamesNb = [
    "januar",
    "februar",
    "mars",
    "april",
    "mai",
    "juni",
    "juli",
    "august",
    "september",
    "oktober",
    "november",
    "desember",
  ];
  const currentMonthName = monthNamesNb[now.getMonth()];
  // Årshjulet ruller 12 måneder fram fra inneværende måned, over årsskiftet.
  // Før dekket det «resten av året» — i slutten av november bare to måneder.
  const span = rollingPlanMonths(now);
  const first = span[0];
  const last = span[span.length - 1];
  const spanText = span
    .map(
      (m) =>
        `${monthNamesNb[m.month - 1]} ${m.year} (month ${m.month}, year ${m.year})`
    )
    .join(", ");
  // Uka i inneværende måned vi er i nå (1-5) — tidligere uker er passert.
  const currentWeek = Math.min(5, Math.ceil(now.getDate() / 7));

  const system = await resolveSystemPrompt("yearly-planner-system", {
    currentYear,
    currentMonthName,
  });

  const channelsText = channels.map((c) => publishChannelLabels[c]).join(", ");

  const profileBlock = await getWorkspaceProfileBlock(userId);

  const prompt = `
Lag en innholdsplan for de neste 12 månedene, fra og med ${currentMonthName} ${first.year} til og med ${monthNamesNb[last.month - 1]} ${last.year}:

Bransje: ${industry}
Kanaler: ${channelsText}
Publiseringsfrekvens: ${frequencyLabels[frequency]}
Målgruppe: ${audienceLabels[audience]}
${tone ? `Tone of voice: ${contentToneLabels[tone]}` : ""}
${importantDates ? `Viktige datoer for bedriften: ${importantDates}` : ""}
${focusTopics ? `Fokusområder/temaer: ${focusTopics}` : ""}
${profileBlock}
PERIODE (gjelder foran alt annet om hvilke måneder planen skal dekke):
- "months" skal ha nøyaktig 12 måneder, i denne rekkefølgen: ${spanText}.
- Hver måned skal ha riktig "month" (1-12), "year" og norsk "monthName" som over. Planen går over årsskiftet — måneder etter desember ligger i ${first.year + 1}.
- Sett "year" på planen til ${currentYear} (startåret).
- I ${currentMonthName} ${first.year} er dagens dato den ${now.getDate()}.: bruk bare "week" ${currentWeek} eller senere, og bare merkedager fra i dag og framover.

KVALITET:
- Bare kanalene over (${channelsText}). "channel" skal være nøyaktig ett av disse navnene.
- Fordel innleggene utover måneden: bruk ulike "week"-verdier (1-5), og legg aldri flere innlegg enn frekvensen tilsier i samme uke.
- Skriv alt på norsk bokmål. Ingen engelske ord der det finnes et vanlig norsk ord (skriv «innlegg», ikke «post»; «tips», ikke «tip»). Unntak: faste formatnavn som «reel» og «story».
- Ingen metakommentarer eller notater til deg selv i teksten (som «ikke bransjerelevant, hopp over»). Passer en merkedag ikke for bransjen, så utelat den.
- Hver idé skal være konkret nok til at bedriften kan lage innlegget direkte.
`;

  const result = streamText({
    model: flagshipModel,
    system,
    prompt,
    output: Output.object({ schema: yearlyPlanStreamSchema }),
  });

  return {
    partialOutputStream: result.partialOutputStream,
    output: result.output,
  };
}
