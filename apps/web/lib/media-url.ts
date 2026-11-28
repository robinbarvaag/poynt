/**
 * Payload bygger media-URL-er som ABSOLUTTE (`${serverURL}/api/media/file/...`)
 * der serverURL er `NEXT_PUBLIC_URL` slik den var da dokumentet ble lagret
 * eller siden ble (pre)rendret. Med `use cache`/cacheComponents skjer det på
 * build-tidspunktet, og Blob-pluginen persisterer verdien i databasen, så en
 * feil eller manglende env-verdi (typisk `http://localhost:3000`) bakes inn og
 * gir døde bilder. Media serveres alltid av appen selv, så vi stripper verten
 * og beholder stien — den virker på alle domener (localhost, preview, prod).
 * Eksterne URL-er (Blob-CDN, Pexels o.l.) har andre stier og passerer uendret.
 *
 * Ren funksjon uten Next-avhengigheter, så den kan brukes både fra
 * `payload.config`/collections (server, CLI) og fra frontend-komponenter.
 */
export function toRelativeMediaUrl(url: string): string {
  if (!url.includes("/api/media/")) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (parsed.pathname.startsWith("/api/media/")) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    // Allerede relativ (`new URL` kaster) — riktig som den er.
  }
  return url;
}

const MEDIA_FILE_PATH = "/api/media/file/";

/**
 * Blob-lagerets offentlige adresse (`https://<lager-id>.public.blob.vercel-storage.com`).
 * Utledes av `BLOB_READ_WRITE_TOKEN` i next.config.mjs og bakes inn ved bygg;
 * tom uten Blob (lokal fillagring).
 */
const MEDIA_BLOB_BASE = process.env.NEXT_PUBLIC_MEDIA_BLOB_BASE || "";

/**
 * Kilden bildeoptimalisereren skal hente fra: fila rett fra Blob i stedet for
 * `/api/media/file/...`. Den ruta går gjennom Payload, som slår opp i
 * databasen for hver fil — hvert nye bildeutsnitt vekket dermed Neon (målt
 * 28.11.2026). Filene ligger åpent i Blob under samme filnavn (Media har ikke
 * `prefix`), så adressen kan regnes ut uten oppslag.
 *
 * Bare til `src` for `next/image`. Lenker som skal stå på eget domene
 * (og:image, JSON-LD, e-post, PDF-lenker) bruker fortsatt `toRelativeMediaUrl`.
 */
export function toBlobMediaUrl(
  url: string,
  blobBase = MEDIA_BLOB_BASE
): string {
  const relative = toRelativeMediaUrl(url);
  if (!(blobBase && relative.startsWith(MEDIA_FILE_PATH))) {
    return relative;
  }
  const file = relative.slice(MEDIA_FILE_PATH.length).split(/[?#]/)[0];
  if (!file || file.includes("/")) {
    return relative;
  }
  try {
    // Payload og Blob koder filnavnet likt; dekod + kod på nytt så en rå
    // (ukodet) verdi også blir riktig.
    return `${blobBase}/${encodeURIComponent(decodeURIComponent(file))}`;
  } catch {
    return relative;
  }
}
