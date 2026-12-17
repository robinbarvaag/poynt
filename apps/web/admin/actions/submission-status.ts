"use server";

import { createFieldGetter } from "@/lib/form-fields";
import { requireAdmin } from "@/lib/require-admin";
import type { SubmissionStatus } from "@/lib/submission-status";
import { db, eq } from "@poynt/on-poynt-db";
import { onPoyntMembershipApplication } from "@poynt/on-poynt-db/schema";

export type SubmissionStatusResult = {
  /** Det hooken registrerte — `null` for innsendinger fra før 17.12.2026. */
  status: SubmissionStatus | null;
  /** Ser ut som en medlemskapssøknad (bedrifts-/org.nr-felt). */
  isMembership: boolean;
  /** Søknaden i On Poynt → Søknader, slik den står nå. */
  application: { id: string; status: string } | null;
};

/**
 * Status for én innsending, til innsendingsvisningen i admin. Søknader slås
 * alltid opp på nytt (den kan være godkjent/avslått siden), og det er den
 * eneste kilden for gamle innsendinger som ikke har lagret status.
 */
export async function getSubmissionStatus(
  submissionId: string | number
): Promise<SubmissionStatusResult> {
  const { payload } = await requireAdmin();
  const doc = await payload.findByID({
    collection: "form-submissions",
    id: submissionId,
    depth: 0,
  });

  const status = (doc.behandling ?? null) as SubmissionStatus | null;
  const get = createFieldGetter(doc.submissionData ?? []);
  const isMembership =
    status?.kind === "membership" ||
    !!get(["bedriftsnavn"]) ||
    !!get(["orgnummer"]);

  let application: SubmissionStatusResult["application"] = null;
  if (isMembership) {
    const [row] = await db
      .select({
        id: onPoyntMembershipApplication.id,
        status: onPoyntMembershipApplication.status,
      })
      .from(onPoyntMembershipApplication)
      .where(eq(onPoyntMembershipApplication.formSubmissionId, String(doc.id)))
      .limit(1);
    application = row ?? null;
  }

  return { status, isMembership, application };
}
