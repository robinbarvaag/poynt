"use client";

import { trpc } from "@/lib/on-poynt/trpc";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  PageShell,
  Skeleton,
  toast,
} from "@poynt/ui";
import { Icon, type IconName } from "@poynt/ui/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SocialPostCard } from "./social-post-card";

const CONNECT_URL = "/on-poynt/api/social/instagram/connect";

/** Tilbakemelding etter turen innom Instagram (kode i adressen). */
const ERROR_MESSAGES: Record<string, string> = {
  avbrutt: "Tilkoblingen ble avbrutt. Ingenting er koblet til.",
  ugyldig:
    "Tilkoblingen tok for lang tid eller ble startet et annet sted. Prøv igjen.",
  tilkobling:
    "Instagram godtok ikke tilkoblingen. Sjekk at kontoen er en bedrifts- eller creator-konto, og prøv igjen.",
  ikke_satt_opp: "Instagram-koblingen er ikke klar ennå.",
};

type Sort = "newest" | "top";

const numberFormat = new Intl.NumberFormat("nb-NO");
const format = (value: number) => numberFormat.format(value);

function formatSynced(date: Date | string | null): string {
  if (!date) return "Ikke hentet ennå";
  return `Sist oppdatert ${new Intl.DateTimeFormat("nb-NO", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date))}`;
}

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card size="sm">
      <CardContent className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon name={icon} className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm">{label}</p>
          <p className="font-heading font-semibold text-2xl">{value}</p>
          {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function SocialMediaClient({
  connected,
  error,
}: {
  connected?: string;
  error?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [sort, setSort] = useState<Sort>("newest");

  // Vis resultatet av tilkoblingen én gang, og rydd adressen etterpå så en
  // omlasting ikke gjentar meldingen.
  useEffect(() => {
    if (!connected && !error) return;
    if (connected) toast.success("Instagram er koblet til.");
    if (error)
      toast.error(ERROR_MESSAGES[error] ?? "Noe gikk galt. Prøv igjen.");
    router.replace("/on-poynt/sosiale-medier");
  }, [connected, error, router]);

  const status = useQuery({
    queryKey: ["social", "status"],
    queryFn: () => trpc.social.status.query(),
  });
  const instagram = status.data?.accounts.find(
    (account) => account.provider === "instagram"
  );

  const posts = useQuery({
    queryKey: ["social", "posts", sort],
    queryFn: () => trpc.social.posts.query({ sort }),
    enabled: Boolean(instagram),
  });

  const refreshAll = () =>
    queryClient.invalidateQueries({ queryKey: ["social"] });

  const sync = useMutation({
    mutationFn: (accountId: string) => trpc.social.sync.mutate({ accountId }),
    onSuccess: (result) => {
      toast.success(`Hentet ${result.postCount} innlegg.`);
      void refreshAll();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Kunne ikke oppdatere.");
      void refreshAll();
    },
  });

  const disconnect = useMutation({
    mutationFn: (accountId: string) =>
      trpc.social.disconnect.mutate({ accountId }),
    onSuccess: () => {
      toast.success("Instagram er koblet fra, og innleggene er slettet her.");
      void refreshAll();
    },
    onError: () => toast.error("Kunne ikke koble fra. Prøv igjen."),
  });

  const summary = posts.data?.summary;

  return (
    <PageShell>
      <PageHeader
        title="Sosiale medier"
        description="Koble til Instagram, så ser du hvilke innlegg som faktisk treffer — og AI-verktøyene lærer hvordan du skriver."
      />

      {/* Kontoen */}
      {status.isLoading ? (
        <Skeleton className="h-36 w-full rounded-3xl" />
      ) : instagram ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-2 text-foreground">
                <Icon name="instagram" className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <CardTitle className="text-base">
                  {instagram.username
                    ? `@${instagram.username}`
                    : (instagram.displayName ?? "Instagram")}
                </CardTitle>
                <CardDescription>
                  {instagram.followersCount !== null &&
                    `${format(instagram.followersCount)} følgere · `}
                  {formatSynced(instagram.lastSyncedAt)}
                </CardDescription>
              </div>
              {instagram.status === "needs_reauth" ? (
                <Badge variant="soft-destructive">Må kobles til på nytt</Badge>
              ) : (
                <Badge variant="soft-primary">Koblet til</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {instagram.lastError && (
              <p className="flex items-start gap-2 text-destructive text-sm">
                <Icon
                  name="alert-triangle"
                  className="mt-0.5 size-4 shrink-0"
                />
                {instagram.lastError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {instagram.status === "needs_reauth" ? (
                <Button asChild size="sm" className="gap-2">
                  {/* Vanlig lenke: tilkoblingen er en full redirect til Instagram. */}
                  <a href={CONNECT_URL} data-no-track>
                    <Icon name="link" className="size-4" />
                    Koble til på nytt
                  </a>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-2"
                  disabled={sync.isPending}
                  onClick={() => sync.mutate(instagram.id)}
                >
                  <Icon
                    name={sync.isPending ? "loader" : "refresh"}
                    className={
                      sync.isPending ? "size-4 animate-spin" : "size-4"
                    }
                  />
                  {sync.isPending ? "Henter innlegg …" : "Oppdater"}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-2 text-muted-foreground"
                disabled={disconnect.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Koble fra Instagram? Innleggene vi har hentet slettes fra On Poynt. Ingenting endres på Instagram."
                    )
                  ) {
                    disconnect.mutate(instagram.id);
                  }
                }}
              >
                <Icon name="trash" className="size-4" />
                Koble fra
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-2 text-foreground">
                <Icon name="instagram" className="size-5" />
              </span>
              <div>
                <CardTitle className="text-base">Instagram</CardTitle>
                <CardDescription>
                  Hent innleggene dine med likerklikk, kommentarer og
                  rekkevidde.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2 text-sm">
              <li className="flex items-start gap-2">
                <Icon
                  name="check"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                />
                Vi leser bare innleggene og tallene dine. Vi kan ikke publisere,
                sende meldinger eller endre noe.
              </li>
              <li className="flex items-start gap-2">
                <Icon
                  name="check"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                />
                Kontoen må være en bedrifts- eller creator-konto. Det bytter du
                til gratis i Instagram-appen (søk etter «profesjonell konto» i
                innstillingene).
              </li>
              <li className="flex items-start gap-2">
                <Icon
                  name="check"
                  className="mt-0.5 size-4 shrink-0 text-primary"
                />
                Du kan koble fra når som helst. Da sletter vi det vi har hentet.
              </li>
            </ul>
            {status.data?.instagramConfigured ? (
              <Button asChild className="gap-2">
                {/* Vanlig lenke: tilkoblingen er en full redirect til Instagram. */}
                <a href={CONNECT_URL} data-no-track>
                  <Icon name="instagram" className="size-4" />
                  Koble til Instagram
                </a>
              </Button>
            ) : (
              <p className="text-muted-foreground text-sm">
                Instagram-koblingen er ikke klar ennå — vi sier fra når du kan
                koble til.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Innleggene */}
      {instagram && (
        <section className="space-y-5">
          {summary && summary.postCount > 0 && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat
                icon="layout-list"
                label="Innlegg hentet"
                value={format(summary.postCount)}
              />
              <Stat
                icon="heart"
                label="Snitt engasjement"
                value={format(summary.averageEngagement)}
                hint="Likerklikk, kommentarer, lagringer og delinger per innlegg"
              />
              <Stat
                icon="eye"
                label="Snitt rekkevidde"
                value={
                  summary.averageReach === null
                    ? "–"
                    : format(summary.averageReach)
                }
                hint="Kontoer som så innlegget"
              />
              <Stat
                icon="calendar-days"
                label="Innlegg per uke"
                value={
                  summary.postsPerWeek === null
                    ? "–"
                    : summary.postsPerWeek.toLocaleString("nb-NO")
                }
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading font-semibold text-xl">
              Innleggene dine
            </h2>
            <div className="flex gap-2">
              {(
                [
                  ["newest", "Nyeste"],
                  ["top", "Traff best"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={sort === value ? "default" : "outline"}
                  aria-pressed={sort === value}
                  onClick={() => setSort(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          {posts.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {["a", "b", "c"].map((key) => (
                <Skeleton key={key} className="h-80 w-full rounded-3xl" />
              ))}
            </div>
          ) : posts.data && posts.data.posts.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {posts.data.posts.map((post) => (
                <SocialPostCard key={post.id} post={post} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon="instagram"
              title="Ingen innlegg hentet ennå"
              description="Vi fant ingen innlegg på kontoen. Har du nettopp lagt ut noe, trykk «Oppdater» over."
            />
          )}
        </section>
      )}
    </PageShell>
  );
}
