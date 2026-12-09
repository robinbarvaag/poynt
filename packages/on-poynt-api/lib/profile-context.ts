import { db } from "@poynt/on-poynt-db";
import {
  onPoyntSocialPost,
  onPoyntToolResult,
  onPoyntWorkspaceProfile,
} from "@poynt/on-poynt-db/schema";
import {
  type ChannelMatchLevel,
  type ChannelRecommendation,
  profileAudienceTypeLabels,
  profileCompanySizeLabels,
  resolveChannelMatchLevel,
} from "@poynt/on-poynt-validators";
import { and, desc, eq } from "drizzle-orm";
import { getActiveWorkspaceId as resolveActiveWorkspaceId } from "./active-workspace";
import { buildSocialContextBlock } from "./social/post-stats";

/**
 * Nullable-variant av det aktive arbeidsområdet — returnerer null i stedet for å
 * kaste når brukeren ikke har noe, så profil-blokken bare faller pent tilbake.
 */
async function getActiveWorkspaceId(userId: string): Promise<string | null> {
  try {
    return await resolveActiveWorkspaceId(userId);
  } catch {
    return null;
  }
}

/**
 * Bygger «felles hjerne»-kontekstblokken fra bedriftsprofilen, så alle AI-
 * verktøyene deler samme forståelse av bedriften (størrelse, målgruppe, mål,
 * kontekst). Returnerer tom streng hvis det ikke finnes profil — da faller
 * verktøyet pent tilbake til kun skjema-svarene. Kaster aldri.
 */
export async function getWorkspaceProfileBlock(
  userId: string
): Promise<string> {
  try {
    const workspaceId = await getActiveWorkspaceId(userId);
    if (!workspaceId) return "";

    const profile = await db.query.onPoyntWorkspaceProfile.findFirst({
      where: eq(onPoyntWorkspaceProfile.workspaceId, workspaceId),
    });
    // Innleggene fra koblede sosiale kontoer er en del av «hjernen» også når
    // profilen ikke er fylt ut ennå.
    const socialBlock = await getSocialPostsBlock(workspaceId);
    if (!profile) return socialBlock;

    const lines: string[] = [];
    if (profile.companySize) {
      lines.push(
        `Bedriftsstørrelse: ${profileCompanySizeLabels[profile.companySize]}`
      );
    }
    if (profile.audienceType) {
      lines.push(
        `Målgruppetype: ${profileAudienceTypeLabels[profile.audienceType]}`
      );
    }
    if (profile.targetAudience) {
      lines.push(`Målgruppe (beskrivelse): ${profile.targetAudience}`);
    }
    if (profile.goals && profile.goals.length > 0) {
      lines.push(`Mål: ${profile.goals.join(", ")}`);
    }
    if (profile.customContext) {
      lines.push(`Ekstra kontekst: ${profile.customContext}`);
    }

    // «Felles hjerne 2.0»: den rike merkevarebriefen. Dette er stemmen alle
    // verktøyene skal skrive i — derfor et eget, tydelig avsnitt i prompten.
    const brief = profile.brandBrief;
    let briefBlock = "";
    if (brief) {
      const briefLines: string[] = [];
      if (brief.toneOfVoice) {
        briefLines.push(`Tone of voice: ${brief.toneOfVoice}`);
      }
      if (brief.coreMessage) {
        briefLines.push(`Kjernebudskap: ${brief.coreMessage}`);
      }
      if (brief.usp) briefLines.push(`USP: ${brief.usp}`);
      if (brief.audienceInsight) {
        briefLines.push(`Målgruppe-innsikt: ${brief.audienceInsight}`);
      }
      if (brief.phrasesWeUse && brief.phrasesWeUse.length > 0) {
        briefLines.push(
          `Setninger de VILLE brukt: ${brief.phrasesWeUse.join(" | ")}`
        );
      }
      if (brief.phrasesWeAvoid && brief.phrasesWeAvoid.length > 0) {
        briefLines.push(
          `Setninger de ALDRI ville brukt: ${brief.phrasesWeAvoid.join(" | ")}`
        );
      }
      if (brief.visualStyle) {
        briefLines.push(`Visuell stil: ${brief.visualStyle}`);
      }
      if (briefLines.length > 0) {
        briefBlock = `\nMerkevarebrief — SKRIV I DENNE STEMMEN:\n${briefLines.join("\n")}\n`;
      }
    }

    // Visuell merkevare-identitet («merkevare-boka»): tagline, farger og fonter
    // gir modellen tone- og stil-signal. Logo-URL utelates (uten verdi for tekst).
    const identity = profile.brandIdentity;
    let identityBlock = "";
    if (identity) {
      const idLines: string[] = [];
      if (identity.tagline) idLines.push(`Tagline: ${identity.tagline}`);
      const colors = (identity.colors ?? []).filter((c) => c?.hex);
      if (colors.length > 0) {
        idLines.push(
          `Farger: ${colors
            .map((c) => (c.name ? `${c.name} (${c.hex})` : c.hex))
            .join(", ")}`
        );
      }
      const fontParts: string[] = [];
      if (identity.fonts?.heading) {
        fontParts.push(`overskrift «${identity.fonts.heading}»`);
      }
      if (identity.fonts?.body) {
        fontParts.push(`brødtekst «${identity.fonts.body}»`);
      }
      if (fontParts.length > 0) {
        idLines.push(`Fonter: ${fontParts.join(", ")}`);
      }
      if (idLines.length > 0) {
        identityBlock = `\nVisuell identitet:\n${idLines.join("\n")}\n`;
      }
    }

    if (lines.length === 0 && !briefBlock && !identityBlock) return socialBlock;
    const profileBlock =
      lines.length > 0
        ? `\nBedriftsprofil (bruk denne aktivt):\n${lines.join("\n")}\n`
        : "";
    return `${profileBlock}${briefBlock}${identityBlock}${socialBlock}`;
  } catch {
    // profilberikelse er valgfri — fortsett uten
    return "";
  }
}

/**
 * Det bedriften faktisk har lagt ut (hentet fra koblede sosiale kontoer):
 * tekstene som traff best. Gir verktøyene den ekte stemmen og et signal om hva
 * følgerne responderer på. Tom streng uten koblede kontoer. Kaster aldri.
 */
async function getSocialPostsBlock(workspaceId: string): Promise<string> {
  try {
    const posts = await db
      .select({
        caption: onPoyntSocialPost.caption,
        likeCount: onPoyntSocialPost.likeCount,
        commentsCount: onPoyntSocialPost.commentsCount,
        insights: onPoyntSocialPost.insights,
        postedAt: onPoyntSocialPost.postedAt,
      })
      .from(onPoyntSocialPost)
      .where(eq(onPoyntSocialPost.workspaceId, workspaceId))
      .orderBy(desc(onPoyntSocialPost.postedAt))
      .limit(50);
    return buildSocialContextBlock(posts);
  } catch {
    return "";
  }
}

const channelMatchLabels: Record<ChannelMatchLevel, string> = {
  strong: "sterk match",
  good: "god match",
  possible: "mulig",
};

/**
 * Henter brukerens siste Kanalveileder-resultat og bygger en kontekstblokk med
 * de anbefalte kanalene. Markedsplanen bruker dette så den BYGGER PÅ retningen
 * brukeren alt har valgt — i stedet for å gjette kanaler på nytt. Slik blir steg
 * 2 (finn kanaler) og steg 3 (lag plan) i dashbord-reisen én sammenhengende
 * flyt. Returnerer tom streng hvis Kanalveilederen ikke er kjørt ennå, så
 * markedsplanen faller pent tilbake til kun skjema-svar. Kaster aldri.
 */
export async function getChannelGuideBlock(userId: string): Promise<string> {
  try {
    const workspaceId = await getActiveWorkspaceId(userId);
    if (!workspaceId) return "";

    const latest = await db.query.onPoyntToolResult.findFirst({
      where: and(
        eq(onPoyntToolResult.workspaceId, workspaceId),
        eq(onPoyntToolResult.toolId, "channel-guide")
      ),
      orderBy: desc(onPoyntToolResult.createdAt),
    });

    const channels = (latest?.result as { channels?: ChannelRecommendation[] })
      ?.channels;
    if (!channels || channels.length === 0) return "";

    const lines = channels
      .filter((c) => c?.name)
      .map((c) => {
        const level = channelMatchLabels[resolveChannelMatchLevel(c)];
        return `- ${c.name} (${level})${c.reason ? `: ${c.reason}` : ""}`;
      });
    if (lines.length === 0) return "";

    return `\nKanaler brukeren alt har valgt i Kanalveilederen — BYGG PLANEN PÅ DISSE (ikke bytt til helt andre kanaler uten god grunn):\n${lines.join("\n")}\n`;
  } catch {
    // kanalberikelse er valgfri — fortsett uten
    return "";
  }
}
