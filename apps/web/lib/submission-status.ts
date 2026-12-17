/**
 * Hva skjedde med en skjema-innsending etter at den ble lagret?
 *
 * Etterarbeidet (Søknader-innboksen, varsel til oss, bekreftelse til
 * avsender) skjer i afterChange-hooken på Innsendinger i payload.config.ts.
 * Hooken skriver resultatet hit (feltet `behandling`), og innsendingsvisningen
 * i admin viser det. Før 17.12.2026 sto det bare en fast tekst om at e-post
 * «er sendt automatisk» — også når ingenting ble sendt.
 */

import type { EmailDelivery } from "@poynt/email/delivery";

/** Hva utsendingen ble — «sent» betyr levert til Resend uten feil. */
export type EmailOutcome =
  | "sent"
  | "redirected"
  | "blocked"
  | "no-api-key"
  | "failed"
  | "none";

export type SubmissionStatus = {
  /** Når hooken var ferdig (ISO). */
  at: string;
  kind: "membership" | "waitlist" | "contact" | "unrecognized";
  /** Medlemskapssøknad: ble den lagt i On Poynt → Søknader? */
  application?: "saved" | "failed" | "missing-email";
  applicationId?: string;
  emails: EmailOutcome;
  /** Hvem varselet gikk til. */
  notified?: string[];
  /** Hvem bekreftelsen gikk til. */
  confirmedTo?: string;
  /** Feilmelding fra lagringen i Søknader. */
  applicationError?: string;
  /** Feilmelding fra e-postutsendingen. */
  emailError?: string;
};

/**
 * Hva en utsending ender som akkurat nå, gitt miljøet: uten RESEND_API_KEY
 * gjør e-postfunksjonene ingenting, og utenfor prod stoppes eller omdirigeres
 * alt (se packages/email/delivery.ts).
 */
export function emailOutcomeFor(
  hasApiKey: boolean,
  delivery: EmailDelivery
): EmailOutcome {
  if (!hasApiKey) return "no-api-key";
  if (delivery.mode === "redirect") return "redirected";
  if (delivery.mode === "blocked") return "blocked";
  return "sent";
}

export type StatusLine = {
  tone: "ok" | "warn" | "error";
  text: string;
  /** Hva linja gjelder — visningen bytter ut «application» med fersk status. */
  topic: "application" | "emails";
};

const list = (addresses?: string[]) =>
  addresses && addresses.length > 0 ? addresses.join(", ") : undefined;

/** Lesbare statuslinjer for innsendingsvisningen i admin. */
export function describeSubmissionStatus(
  status: SubmissionStatus
): StatusLine[] {
  const lines: StatusLine[] = [];

  if (status.kind === "membership") {
    if (status.application === "saved") {
      lines.push({
        tone: "ok",
        topic: "application",
        text: "Lagt i On Poynt → Søknader.",
      });
    } else if (status.application === "missing-email") {
      lines.push({
        tone: "error",
        topic: "application",
        text: "IKKE lagt i Søknader: fant ingen e-postadresse til søkeren. Sjekk at e-postfeltet i skjemaet heter «dinepost».",
      });
    } else if (status.application === "failed") {
      lines.push({
        tone: "error",
        topic: "application",
        text: `IKKE lagt i Søknader (databasefeil) — må legges inn manuelt.${status.applicationError ? ` Feil: ${status.applicationError}` : ""}`,
      });
    }
  }

  if (status.kind === "unrecognized") {
    lines.push({
      tone: "warn",
      topic: "emails",
      text: "Skjemaet ble ikke kjent igjen (fant ikke både e-post og melding), så ingen e-post er sendt.",
    });
    return lines;
  }

  const notified = list(status.notified);
  const confirmed = status.confirmedTo;
  switch (status.emails) {
    case "sent": {
      const parts = [
        notified ? `varsel til ${notified}` : null,
        confirmed ? `bekreftelse til ${confirmed}` : null,
      ].filter(Boolean);
      lines.push(
        parts.length > 0
          ? {
              tone: "ok",
              topic: "emails",
              text: `E-post sendt: ${parts.join(" og ")}.`,
            }
          : { tone: "warn", topic: "emails", text: "Ingen e-post sendt." }
      );
      if (!notified && status.kind !== "waitlist") {
        lines.push({
          tone: "warn",
          topic: "emails",
          text: "Ingen varslingsadresse er satt (Nettsted-innstillinger), så dere fikk ikke varsel.",
        });
      }
      break;
    }
    case "redirected":
      lines.push({
        tone: "warn",
        topic: "emails",
        text: "E-posten gikk ikke til ekte mottakere (ikke produksjon) — den ble sendt til EMAIL_DEV_REDIRECT i stedet.",
      });
      break;
    case "blocked":
      lines.push({
        tone: "warn",
        topic: "emails",
        text: "Ingen e-post sendt: innsendingen kom inn utenfor produksjon, der utsending er stoppet.",
      });
      break;
    case "no-api-key":
      lines.push({
        tone: "error",
        topic: "emails",
        text: "Ingen e-post sendt: RESEND_API_KEY mangler.",
      });
      break;
    case "failed":
      lines.push({
        tone: "error",
        topic: "emails",
        text: `E-postutsendingen feilet.${status.emailError ? ` Feil: ${status.emailError}` : ""}`,
      });
      break;
    case "none":
      lines.push({
        tone: "warn",
        topic: "emails",
        text: "Ingen e-post sendt.",
      });
      break;
  }

  return lines;
}
