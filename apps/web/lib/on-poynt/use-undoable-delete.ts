"use client";

import { type OnPoyntTrpc, trpc, trpcKeepalive } from "@/lib/on-poynt/trpc";
import { toast } from "@poynt/ui";
import { useCallback, useEffect, useRef } from "react";
import { createDeleteQueue } from "./undoable-delete";

/** Hvor lenge «Angre» står fremme før slettingen faktisk utføres. */
export const UNDO_WINDOW_MS = 6000;

export interface UndoableDeleteOptions {
  /** Unik nøkkel — som regel id-en til det som slettes. */
  key: string;
  /** Teksten i toasten, f.eks. «Oppgaven er slettet». */
  message: string;
  /** Vises (og elementet legges tilbake) hvis slettingen feiler. */
  errorMessage: string;
  /** Fjerner elementet fra UI-et med en gang. */
  hide: () => void;
  /** Legger elementet tilbake (ved «Angre» eller feil). */
  restore: () => void;
  /** Selve slettingen, med tRPC-klienten som skal brukes. */
  commit: (api: OnPoyntTrpc) => Promise<unknown>;
  /** Etter at slettingen er gjort på serveren. */
  onCommitted?: () => void;
}

/**
 * «Slettet — Angre» i stedet for sletting uten vei tilbake. Elementet forsvinner
 * fra UI-et med en gang, en toast med «Angre» står i {@link UNDO_WINDOW_MS},
 * og slettingen sendes først når toasten går ut eller lukkes. Feiler den,
 * legges elementet tilbake med en feilmelding.
 *
 * Ingenting blir hengende uslettet: ventende slettinger utføres når komponenten
 * forsvinner (navigasjon, dialog lukkes) og når siden skjules eller forlates
 * (`visibilitychange`/`pagehide`, da med `keepalive` så kallet overlever).
 */
export function useUndoableDelete() {
  const queueRef = useRef(createDeleteQueue<OnPoyntTrpc>());
  const toastIds = useRef(new Map<string, string | number>());

  useEffect(() => {
    const queue = queueRef.current;
    const toasts = toastIds.current;
    const flush = (api: OnPoyntTrpc) => {
      if (queue.size === 0) return;
      // Køen tømmes synkront først — toast.dismiss utløser onDismiss, som da
      // ikke finner noe å slette.
      void queue.flushAll(api);
      for (const id of toasts.values()) toast.dismiss(id);
      toasts.clear();
    };
    const onPageHide = () => flush(trpcKeepalive);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush(trpcKeepalive);
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      flush(trpc);
    };
  }, []);

  return useCallback((options: UndoableDeleteOptions) => {
    const queue = queueRef.current;
    const { key } = options;
    const scheduled = queue.schedule(key, {
      commit: options.commit,
      restore: options.restore,
      onCommitted: options.onCommitted,
      onError: () => toast.error(options.errorMessage),
    });
    // Dobbeltklikk før elementet er borte — det venter allerede.
    if (!scheduled) return;
    options.hide();

    const commit = () => {
      toastIds.current.delete(key);
      void queue.commit(key, trpc);
    };
    const id = toast(options.message, {
      duration: UNDO_WINDOW_MS,
      action: {
        label: "Angre",
        onClick: () => {
          toastIds.current.delete(key);
          queue.undo(key);
        },
      },
      onAutoClose: commit,
      onDismiss: commit,
    });
    toastIds.current.set(key, id);
  }, []);
}
