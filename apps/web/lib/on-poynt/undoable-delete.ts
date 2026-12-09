/**
 * Ren logikk bak «Slettet — Angre» (se `use-undoable-delete.ts`). Ingen React
 * her, så den kan testes for seg.
 *
 * En sletting går gjennom tre tilstander: skjult i UI-et (ventende) → enten
 * angret (lagt tilbake) eller utført (slettet på serveren). Hver nøkkel kan
 * bare avsluttes én gang — `undo` og `commit` er trygge å kalle flere ganger
 * og fra flere kilder (toast-timer, lukk-knapp, unmount, `pagehide`).
 */

export interface PendingDelete<C> {
  /** Selve slettingen. Kalles først når angrevinduet er over. */
  commit: (ctx: C) => Promise<unknown>;
  /** Legger elementet tilbake i UI-et (ved «Angre» eller feil). */
  restore: () => void;
  /** Slettingen feilet — elementet er allerede lagt tilbake. */
  onError?: (error: unknown) => void;
  /** Slettingen gikk gjennom på serveren. */
  onCommitted?: () => void;
}

export interface DeleteQueue<C> {
  /** Legger en sletting i kø. `false` hvis nøkkelen allerede venter. */
  schedule: (key: string, entry: PendingDelete<C>) => boolean;
  /** Angrer — `false` hvis nøkkelen ikke venter (allerede utført/angret). */
  undo: (key: string) => boolean;
  /** Utfører slettingen nå. `false` hvis den ikke ventet eller feilet. */
  commit: (key: string, ctx: C) => Promise<boolean>;
  /** Utfører alle ventende slettinger (unmount, siden forlates). */
  flushAll: (ctx: C) => Promise<void>;
  has: (key: string) => boolean;
  readonly size: number;
}

export function createDeleteQueue<C>(): DeleteQueue<C> {
  const pending = new Map<string, PendingDelete<C>>();

  const commit = async (key: string, ctx: C): Promise<boolean> => {
    const entry = pending.get(key);
    if (!entry) return false;
    // Ut av køen før await, så et nytt kall (f.eks. onDismiss rett etter
    // onAutoClose) ikke sletter to ganger.
    pending.delete(key);
    try {
      await entry.commit(ctx);
    } catch (error) {
      entry.restore();
      entry.onError?.(error);
      return false;
    }
    entry.onCommitted?.();
    return true;
  };

  return {
    schedule(key, entry) {
      if (pending.has(key)) return false;
      pending.set(key, entry);
      return true;
    },
    undo(key) {
      const entry = pending.get(key);
      if (!entry) return false;
      pending.delete(key);
      entry.restore();
      return true;
    },
    commit,
    async flushAll(ctx) {
      // Alle nøklene hentes ut synkront før første await.
      await Promise.all([...pending.keys()].map((key) => commit(key, ctx)));
    },
    has: (key) => pending.has(key),
    get size() {
      return pending.size;
    },
  };
}

/** Hvor et element stod, så det kan legges tilbake på samme plass. */
export interface ListPosition {
  index: number;
  /** Nøkkelen til elementet rett etter — mer robust enn indeksen alene. */
  nextKey: string | null;
}

export function positionOf<T>(
  list: readonly T[],
  key: string,
  getKey: (item: T) => string
): ListPosition {
  const index = list.findIndex((x) => getKey(x) === key);
  if (index === -1) return { index: list.length, nextKey: null };
  const next = list[index + 1];
  return { index, nextKey: next ? getKey(next) : null };
}

/**
 * Legger `item` tilbake der det stod. Står naboen etter fortsatt i lista,
 * havner det rett foran den (andre elementer kan ha blitt slettet/lagt til i
 * mellomtiden); ellers på den gamle indeksen, avgrenset til lista. Ligger
 * elementet der allerede, returneres lista uendret.
 */
export function reinsert<T>(
  list: readonly T[],
  item: T,
  position: ListPosition,
  getKey: (item: T) => string
): T[] {
  const key = getKey(item);
  if (list.some((x) => getKey(x) === key)) return [...list];
  let at = -1;
  if (position.nextKey !== null) {
    at = list.findIndex((x) => getKey(x) === position.nextKey);
  }
  if (at === -1) at = Math.min(position.index, list.length);
  return [...list.slice(0, at), item, ...list.slice(at)];
}
