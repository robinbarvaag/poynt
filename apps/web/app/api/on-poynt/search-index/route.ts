import { getSessionWithMembership } from "@/lib/membership";
import { hasActiveAccess } from "@/lib/membership/has-active-access";
import config from "@/payload.config";
import { type NextRequest, NextResponse } from "next/server";
import { getPayload } from "payload";

export type SearchIndexItem = {
  title: string;
  href: string;
  format: "guide" | "kurs";
};

/**
 * Lett søkeindeks for det globale søket (⌘K): alt publisert Læring-innhold
 * (guider, kurs) som tittel + lenke. Hentes lazy første gang paletten
 * åpnes og caches på klienten. Krever aktivt medlemskap som resten av on-poynt.
 */
export async function GET(req: NextRequest) {
  const session = await getSessionWithMembership(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasActiveAccess(session.membership)) {
    return NextResponse.json(
      { error: "Krever aktivt medlemskap" },
      { status: 403 }
    );
  }

  try {
    const payload = await getPayload({ config });
    const published = { _status: { equals: "published" } } as const;
    // Kurs-flagget leses direkte fra globalen (ikke getFeatureFlags) siden
    // "use cache" ikke gjelder i route handlers.
    const features = await payload
      .findGlobal({ slug: "on-poynt-features" })
      .catch(() => null);
    const laeringEnabled = features?.laering !== false;
    // Uten Læring er verken guider eller kurs tilgjengelige.
    if (!laeringEnabled) return NextResponse.json({ items: [] });
    const kursEnabled = features?.kurs !== false;
    const [guides, courses] = await Promise.all([
      payload.find({
        collection: "guides",
        where: published,
        depth: 0,
        limit: 300,
        select: { title: true, slug: true },
      }),
      kursEnabled
        ? payload.find({
            collection: "courses",
            where: published,
            depth: 0,
            limit: 300,
            select: { title: true, slug: true },
          })
        : Promise.resolve({ docs: [] }),
    ]);

    const items: SearchIndexItem[] = [
      ...guides.docs.map((g) => ({
        title: g.title,
        href: `/on-poynt/ressurser/${g.slug}`,
        format: "guide" as const,
      })),
      ...courses.docs.map((c) => ({
        title: c.title,
        href: `/on-poynt/kurs/${c.slug}`,
        format: "kurs" as const,
      })),
    ];

    return NextResponse.json({ items });
  } catch (error) {
    console.error("Search index failed:", error);
    return NextResponse.json({ items: [] });
  }
}
