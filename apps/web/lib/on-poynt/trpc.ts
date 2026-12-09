"use client";

import type { AppRouter } from "@poynt/on-poynt-api";
import { createTRPCClient, httpBatchLink } from "@trpc/client";

function getBaseUrl() {
  if (typeof window !== "undefined") {
    // Browser should use relative path
    return "";
  }

  // SSR should use absolute url
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${getBaseUrl()}/on-poynt/api/trpc`,
    }),
  ],
});

export type OnPoyntTrpc = typeof trpc;

/**
 * Samme klient, men med `keepalive: true` — forespørselen fullføres selv om
 * siden lukkes. Kun for små kall når siden forlates (f.eks. ventende
 * slettinger i `useUndoableDelete`); nettleseren tillater bare ~64 kB i alt.
 */
export const trpcKeepalive: OnPoyntTrpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${getBaseUrl()}/on-poynt/api/trpc`,
      fetch: (url, options) =>
        fetch(url, { ...(options as RequestInit), keepalive: true }),
    }),
  ],
});
