import { toBlobMediaUrl, toRelativeMediaUrl } from "@/lib/media-url";
import NextImage, { type ImageProps } from "next/image";

/**
 * Strukturell delmengde av en Payload `Media`-ressurs. Vi tar imot en løs type
 * (ikke hele `Media`-interfacet) slik at også oppslag med `depth` 0/1 og
 * felt-delmengder (`{ url, alt }`) passer uten casting på kallstedet.
 */
export type MediaResource = {
  url?: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  /** Fokuspunkt i prosent (0–100). Payload `focalPoint`. */
  focalX?: number | null;
  focalY?: number | null;
  /**
   * Base64 LQIP for `placeholder="blur"`. Payload genererer ikke dette ut av
   * boksen — feltet leses kun hvis en plugin/hook fyller det ut senere.
   */
  blurDataURL?: string | null;
  /**
   * Kreditering for stock-bilder (Pexels/Giphy), satt ved import. Vises via
   * `<MediaCredit>`. Tom for vanlige opplastede bilder.
   */
  creditLine?: string | null;
  /** Lenke til kilden (fotografprofil / Giphy-side) for krediteringen. */
  sourceUrl?: string | null;
  /**
   * Redaktørens valg «Vis hele bildet»: grafikk/logo/bilde med tekst som
   * aldri skal beskjæres. `<PayloadImage>` bytter da `object-cover` med
   * `object-contain`, så alle rammer (kort, modal, hero) viser hele bildet.
   */
  showWhole?: boolean | null;
  /**
   * «Privat bilde» i Media. Slike hentes fortsatt via Payload (som sjekker
   * tilgang) i stedet for rett fra Blob — se `pickImageSource`.
   */
  isPrivate?: boolean | null;
  /**
   * Genererte bildestørrelser fra Payload (`upload.imageSizes`). `large`
   * (maks 2400 px bred, webp) foretrekkes som `src` av `<PayloadImage>`; `og`
   * (1200×630-beskjæring) brukes til delingskort. Nevnte nøkler holder typen
   * strukturelt kompatibel med Payloads genererte `Media`-type.
   */
  sizes?: {
    large?: MediaSize | null;
    og?: MediaSize | null;
  } | null;
};

export type MediaSize = {
  url?: string | null;
  width?: number | null;
  height?: number | null;
};

type MediaInput = MediaResource | number | null | undefined;

/** Trekker ut en Payload-media-ressurs fra et oppslag (ignorerer rene id-er). */
function asResource(media: MediaInput): MediaResource | null {
  return media && typeof media === "object" ? media : null;
}

export { toRelativeMediaUrl };

/**
 * Løser URL-en til et Payload-media direkte fra `.url`, normalisert til
 * host-relativ sti for app-servert media (se `toRelativeMediaUrl`). Bruk denne
 * der et råstreng-`src` trengs (f.eks. når URL-en sendes videre til en
 * `@poynt/ui`-komponent). En allerede-løst streng normaliseres på samme måte.
 */
export function resolveMediaUrl(
  media: MediaInput | string
): string | undefined {
  const url =
    typeof media === "string"
      ? media || undefined
      : (asResource(media)?.url ?? undefined);
  return url ? toRelativeMediaUrl(url) : undefined;
}

/**
 * Velger kilden `<PayloadImage>` skal rendre: `sizes.large` (webp, maks 2400 px)
 * når Payload har generert den, ellers originalen. Media lastet opp før
 * `large`-størrelsen fantes mangler varianten til de er regenerert
 * (scripts/regenerate-media-sizes.ts), og svg/gif-animasjoner hopper sharp
 * over — begge faller pent tilbake til originalen.
 *
 * Kilden pekes rett på Blob (`toBlobMediaUrl`), så bildeoptimalisereren ikke
 * går veien om Payload og databasen for hver fil. Private bilder beholder
 * Payload-ruta, som håndhever tilgangen.
 */
export function pickImageSource(resource: MediaResource): {
  src: string;
  width?: number;
  height?: number;
} | null {
  const toSource =
    resource.isPrivate === true ? toRelativeMediaUrl : toBlobMediaUrl;
  const large = resource.sizes?.large;
  if (large?.url) {
    return {
      src: toSource(large.url),
      width: large.width ?? undefined,
      height: large.height ?? undefined,
    };
  }
  if (!resource.url) return null;
  return {
    src: toSource(resource.url),
    width: resource.width ?? undefined,
    height: resource.height ?? undefined,
  };
}

export type PayloadImageProps = Omit<ImageProps, "src" | "alt"> & {
  /** Payload-media-objekt (eller `null`/id ved manglende opplasting). */
  media: MediaInput;
  /** Overstyrer alt-teksten fra mediet. */
  alt?: string;
};

/**
 * Intern bilde-komponent for alle Payload-media. Innkapsler URL-løsing,
 * fokuspunkt (→ `object-position`), intrinsiske dimensjoner og valgfri
 * blur-placeholder, så kallstedene slipper å duplisere logikken.
 *
 * Returnerer `null` når mediet mangler — kallstedet håndterer eget tomt-tilfelle.
 */
export function PayloadImage({
  media,
  alt,
  style,
  sizes,
  fill,
  width,
  height,
  className,
  ...rest
}: PayloadImageProps) {
  const resource = asResource(media);
  const source = resource ? pickImageSource(resource) : null;
  if (!(resource && source)) {
    return null;
  }
  const src = source.src;

  const resolvedAlt = alt ?? resource.alt ?? "";

  // «Vis hele bildet» (grafikk/logo/tekst): aldri beskjær. Kallstedene ber om
  // `object-cover` — vi bytter til `object-contain` med litt luft, sentrert,
  // så valget gjelder i alle rammer uten at hvert kallsted må vite om det.
  const showWhole = resource.showWhole === true;
  const resolvedClassName = showWhole
    ? `${(className ?? "").replace(/\bobject-cover\b/g, "object-contain")} p-3`
    : className;

  // Fokuspunkt → object-position. Slår kun inn med object-cover, men er
  // ufarlig ellers. Kallstedets egen `style` vinner ved konflikt.
  const mergedStyle =
    !showWhole && resource.focalX != null && resource.focalY != null
      ? {
          objectPosition: `${resource.focalX}% ${resource.focalY}%`,
          ...style,
        }
      : style;

  const blur = resource.blurDataURL
    ? ({ placeholder: "blur", blurDataURL: resource.blurDataURL } as const)
    : {};

  // Hold `fill` og `width`/`height` gjensidig utelukkende — Next krever det.
  const dimensionProps: Partial<ImageProps> = fill
    ? { fill: true, sizes: sizes ?? "100vw" }
    : {
        width: width ?? source.width,
        height: height ?? source.height,
        ...(sizes ? { sizes } : {}),
      };

  return (
    <NextImage
      src={src}
      alt={resolvedAlt}
      className={resolvedClassName}
      style={mergedStyle}
      {...blur}
      {...dimensionProps}
      {...rest}
    />
  );
}
