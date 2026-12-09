"use client";

import { Badge, Card } from "@poynt/ui";
import { Icon, type IconName } from "@poynt/ui/icons";
import { useState } from "react";

export interface SocialPostView {
  id: string;
  caption: string | null;
  mediaType: string | null;
  mediaProductType: string | null;
  imageUrl: string | null;
  permalink: string | null;
  postedAt: Date | string | null;
  likeCount: number | null;
  commentsCount: number | null;
  insights: { reach?: number; saved?: number; shares?: number } | null;
  engagement: number;
  engagementRate: number | null;
}

const numberFormat = new Intl.NumberFormat("nb-NO");

function typeLabel(post: SocialPostView): string {
  if (post.mediaProductType === "REELS") return "Reel";
  if (post.mediaType === "CAROUSEL_ALBUM") return "Karusell";
  if (post.mediaType === "VIDEO") return "Video";
  return "Bilde";
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: number | null | undefined;
}) {
  if (value === null || value === undefined) return null;
  return (
    <span className="inline-flex items-center gap-1.5" title={label}>
      <Icon name={icon} className="size-4 text-muted-foreground" />
      <span className="sr-only">{label}: </span>
      {numberFormat.format(value)}
    </span>
  );
}

/**
 * Ett innlegg hentet fra en koblet konto: bildet, teksten og tallene.
 * Bildet ligger hos plattformen, og lenkene dit utløper — feiler lastingen,
 * viser vi en rolig plassholder i stedet for et ødelagt bilde.
 */
export function SocialPostCard({ post }: { post: SocialPostView }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = post.imageUrl && !imageFailed;
  const date = post.postedAt
    ? new Intl.DateTimeFormat("nb-NO", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(post.postedAt))
    : null;

  return (
    <Card className="h-full gap-0 py-0">
      <div className="relative aspect-square bg-muted">
        {showImage ? (
          // Bilde fra plattformens CDN (signert, utløper) — ikke i
          // mediebiblioteket vårt, så <PayloadImage> gjelder ikke her.
          <img
            src={post.imageUrl ?? ""}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="size-full object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <Icon name="image" className="size-8" strokeWidth={1.5} />
          </span>
        )}
        <Badge variant="secondary" size="sm" className="absolute top-3 left-3">
          {typeLabel(post)}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        {date && <p className="text-muted-foreground text-xs">{date}</p>}
        <p className="line-clamp-4 flex-1 whitespace-pre-line text-sm">
          {post.caption?.trim() || "Uten tekst"}
        </p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-sm">
          <Metric icon="heart" label="Likerklikk" value={post.likeCount} />
          <Metric
            icon="message-square"
            label="Kommentarer"
            value={post.commentsCount}
          />
          <Metric icon="eye" label="Rekkevidde" value={post.insights?.reach} />
          {post.permalink && (
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 font-medium text-primary text-sm hover:underline"
            >
              Åpne
              <Icon name="external-link" className="size-3.5" />
            </a>
          )}
        </div>
      </div>
    </Card>
  );
}
