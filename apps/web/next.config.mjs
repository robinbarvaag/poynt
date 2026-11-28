import { withPayload } from "@payloadcms/next/withPayload";

// Blob-lagerets offentlige adresse, utledet av tokenet på samme måte som
// @payloadcms/storage-vercel-blob gjør. Lager-id-en er ikke hemmelig — den står
// i alle Blob-URL-er. Brukes av `toBlobMediaUrl` (lib/media-url.ts), så
// bildeoptimalisereren henter filene rett fra Blob, utenom Payload og databasen.
const blobStoreId = process.env.BLOB_READ_WRITE_TOKEN?.match(
  /^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i
)?.[1]?.toLowerCase();

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_MEDIA_BLOB_BASE: blobStoreId
      ? `https://${blobStoreId}.public.blob.vercel-storage.com`
      : "",
  },
  // Your Next.js config here
  // reactCompiler: true, // Disabled - not compatible with Payload CMS yet
  turbopack: false,
  // Instant Navigations (Next 16.3 preview): dynamisk-som-standard + gjenbrukbart
  // rute-skall som prefetches én gang per rute i stedet for per lenke
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Bruk optimalisering i produksjon, unoptimized lokalt for raskere dev
    unoptimized: process.env.NODE_ENV === "development",
    remotePatterns: [
      {
        // Vercel Blob Storage CDN
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
      {
        // Podkast-cover fra RSS-feeden (Spotify for Creators / Anchor).
        // Speiler OPTIMIZED_COVER_HOSTS i lib/podcast-cards.tsx.
        protocol: "https",
        hostname: "d3t3ozftmdmh3i.cloudfront.net",
      },
      {
        // Egen app-host: Payload serverer media som absolutt URL
        // (https://<host>/api/media/file/...), så Next sin image-optimizer må
        // godta hosten. *.vercel.app dekker både prod-aliaset og preview-deploys.
        protocol: "https",
        hostname: "*.vercel.app",
      },
      {
        // Egendomene (tas i bruk ved lansering)
        protocol: "https",
        hostname: "poynt.no",
      },
      {
        protocol: "https",
        hostname: "www.poynt.no",
      },
    ],
  },
};

export default withPayload(nextConfig);
