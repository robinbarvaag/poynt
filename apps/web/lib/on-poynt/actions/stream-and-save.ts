import "server-only";

import { getSessionWithMembership } from "@/lib/membership";
import { hasActiveAccess } from "@/lib/membership/has-active-access";
import { createStreamableValue } from "@ai-sdk/rsc";
import { getActiveWorkspaceId } from "@poynt/on-poynt-api/lib/active-workspace";
import { db } from "@poynt/on-poynt-db";
import { onPoyntToolResult } from "@poynt/on-poynt-db/schema";
import type { DeepPartial } from "ai";
import { headers } from "next/headers";
import { after } from "next/server";

/** Lagret resultat slik klienten får det tilbake. */
export interface SavedToolResultRef {
  id: string;
  /** ISO-tidspunkt (Date kan ikke serialiseres i en streamable value). */
  createdAt: string;
}

/** Det en strømmende server action returnerer til `useToolStream`. */
export interface ToolStreamResponse<T> {
  value: ReturnType<typeof createStreamableValue<DeepPartial<T>>>["value"];
  saved: ReturnType<
    typeof createStreamableValue<SavedToolResultRef | null>
  >["value"];
}

/** Innlogget medlem + den AKTIVE bedriften (låses når genereringen starter). */
export async function requireToolSession() {
  const headersList = await headers();
  const req = new Request("http://localhost", { headers: headersList });
  const session = await getSessionWithMembership(req);
  if (!session || !hasActiveAccess(session.membership)) {
    throw new Error("Ikke innlogget");
  }
  const workspaceId = await getActiveWorkspaceId(session.user.id);
  return { userId: session.user.id, workspaceId };
}

/**
 * Strømmer delobjektene til klienten OG lagrer det ferdige resultatet på
 * serveren. Før ble resultatet lagret fra nettleseren når strømmen var ferdig —
 * lastet medlemmet siden på nytt i løpet av de to minuttene en markedsplan tar,
 * var alt borte. Nå fullføres genereringen og lagringen uansett (`after` holder
 * funksjonen i live på Vercel), og siden viser det lagrede ved neste lasting.
 *
 * Lagret == vist: det er det siste delobjektet (det klienten så) som lagres.
 */
export function streamAndSave<T>({
  partialOutputStream,
  workspaceId,
  toolId,
  title,
  inputs,
  buildResult,
  afterSave,
}: {
  partialOutputStream: AsyncIterable<DeepPartial<T>>;
  workspaceId: string;
  toolId: string;
  title: string;
  inputs: Record<string, unknown>;
  buildResult: (data: DeepPartial<T>) => Record<string, unknown>;
  /** Ekstra arbeid etter lagring (f.eks. oppgaver fra markedsplanen). */
  afterSave?: (data: DeepPartial<T>) => Promise<void>;
}): ToolStreamResponse<T> {
  const stream = createStreamableValue<DeepPartial<T>>();
  const saved = createStreamableValue<SavedToolResultRef | null>();

  const work = (async () => {
    let last: DeepPartial<T> | undefined;
    try {
      for await (const partial of partialOutputStream) {
        last = partial;
        // Har nettleseren gått, skal genereringen likevel fullføres.
        try {
          stream.update(partial);
        } catch {
          // klienten lytter ikke lenger
        }
      }
      stream.done();
    } catch (error) {
      try {
        stream.error(error);
      } catch {
        // klienten lytter ikke lenger
      }
      saved.done(null);
      return;
    }

    if (!last) {
      saved.done(null);
      return;
    }

    try {
      const id = crypto.randomUUID();
      const [row] = await db
        .insert(onPoyntToolResult)
        .values({
          id,
          workspaceId,
          toolId,
          title,
          inputs,
          result: buildResult(last),
        })
        .returning();
      if (afterSave) {
        await afterSave(last).catch((error) => {
          console.error(`[${toolId}] afterSave feilet:`, error);
        });
      }
      saved.done({ id: row.id, createdAt: row.createdAt.toISOString() });
    } catch (error) {
      console.error(`[${toolId}] kunne ikke lagre resultatet:`, error);
      saved.done(null);
    }
  })();

  after(() => work);

  return { value: stream.value, saved: saved.value };
}
