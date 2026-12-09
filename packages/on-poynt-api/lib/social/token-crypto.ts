import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

/**
 * Kryptering av tilgangstokens fra sosiale plattformer før de lagres i
 * databasen (AES-256-GCM). Et token gir lesetilgang til en kundes konto, så
 * det skal aldri ligge i klartekst — verken i databasen, i en backup eller i
 * en Neon-branch som kopieres til utvikling.
 *
 * Nøkkelen utledes fra `SOCIAL_TOKEN_SECRET` (foretrukket), ellers
 * `BETTER_AUTH_SECRET`. Dev og prod har ulike hemmeligheter, så et token
 * kopiert fra prod-databasen til dev er ubrukelig der — med vilje.
 *
 * Format: `v1.<iv>.<tag>.<chiffer>` (base64url).
 */
const VERSION = "v1";
const TAG_LENGTH = 16;

function key(): Buffer {
  const secret =
    process.env.SOCIAL_TOKEN_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "SOCIAL_TOKEN_SECRET eller BETTER_AUTH_SECRET må være satt for å lagre tokens"
    );
  }
  return createHash("sha256").update(`poynt-social-token:${secret}`).digest();
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv, {
    authTagLength: TAG_LENGTH,
  });
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  return [
    VERSION,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/** Kaster hvis teksten er tuklet med eller kryptert med en annen nøkkel. */
export function decryptToken(stored: string): string {
  const [version, iv, tag, encrypted] = stored.split(".");
  if (version !== VERSION || !iv || !tag || !encrypted) {
    throw new Error("Ukjent token-format");
  }
  const authTag = Buffer.from(tag, "base64url");
  // Krev full tag-lengde — en forkortet tag ville svekket integritetssjekken.
  if (authTag.length !== TAG_LENGTH) throw new Error("Ugyldig token-tag");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(iv, "base64url"),
    { authTagLength: TAG_LENGTH }
  );
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
