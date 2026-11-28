import { RichText } from "@/components/rich-text";
import { ServiceModal } from "@/components/service-modal";
import { ServiceModalPreview } from "@/components/service-modal-preview";
import { resolveMedia } from "@/lib/payload";
import { formatServicePrice, withContactSource } from "@/lib/service";
import config from "@/payload.config";
import { cacheLife, cacheTag } from "next/cache";
import { getPayload } from "payload";
import { Suspense } from "react";

interface ModalPageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Intercepting-route: fanger opp klient-navigasjon til /tjenester/[slug] og
 * viser tjenesten i et modal oppå siden brukeren står på. Ved
 * refresh/direktelenke — og for crawlere — faller man gjennom til den fulle
 * tjenestesiden i stedet.
 */
async function getService(slug: string) {
  "use cache: remote";
  cacheTag("cms");
  cacheLife("max");

  const payload = await getPayload({ config });

  const services = await payload.find({
    collection: "services",
    where: {
      slug: { equals: slug },
      active: { equals: true },
      _status: { equals: "published" },
    },
    depth: 2,
    limit: 1,
  });

  return services.docs[0] || null;
}

export default function InterceptedServicePage({ params }: ModalPageProps) {
  // params er runtime-data i en intercepting-route (ingen statiske params) —
  // les dem bak en Suspense-grense slik at navigasjonen forblir instant.
  // Fallbacken er selve modal-skallet med kortets data (fra klient-cachen),
  // så brukeren får respons i samme øyeblikk som klikket — ikke først når
  // serveren har svart.
  return (
    <Suspense fallback={<ServiceModalPreview />}>
      <ServiceModalLoader params={params} />
    </Suspense>
  );
}

async function ServiceModalLoader({
  params,
}: {
  params: ModalPageProps["params"];
}) {
  const { slug } = await params;
  const service = await getService(slug);
  if (!service) return null;

  const media = resolveMedia(service.image);
  const ctaHref = withContactSource(
    service.ctaLink || "/kontakt",
    service.name,
    `/tjenester/${slug}`
  );

  return (
    <ServiceModal
      slug={slug}
      service={{
        id: service.id,
        name: service.name,
        price: formatServicePrice(service),
        description: service.shortDescription,
        eyebrow: "Tjeneste",
        image: media ?? undefined,
        ctaLabel: service.ctaText || "Ta kontakt",
        ctaHref,
      }}
      details={
        service.content ? (
          <div className="prose max-w-none prose-headings:text-foreground prose-p:text-foreground prose-a:text-primary prose-strong:text-foreground">
            <RichText data={service.content} />
          </div>
        ) : undefined
      }
    />
  );
}
