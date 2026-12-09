"use client";

import {
  type BusinessIdentity,
  CHANNEL_META,
  type ChannelKey,
  type ScheduledPost,
  channelMeta,
  daysInMonth as countDaysInMonth,
  deriveDay,
  normalizeChannel,
  parseISODate,
  toISODate,
  weekSlots,
} from "@/lib/on-poynt/scheduled-posts";
import { useUndoableDelete } from "@/lib/on-poynt/use-undoable-delete";
import {
  type GeneratePostRequest,
  type MonthContent,
  planMonthYear,
} from "@poynt/on-poynt-validators";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  toast,
} from "@poynt/ui";
import { Icon } from "@poynt/ui/icons";
import { cn } from "@poynt/ui/lib/utils";
import type { DeepPartial } from "ai";
import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import { ChannelVariants } from "./channel-variants";
import { DayComposer } from "./day-composer";
import { PostPreview } from "./post-preview";

type PartialMonth = DeepPartial<MonthContent>;

interface PlannerCalendarProps {
  /** Måneder fra årshjulet (allerede filtrert: monthName finnes). */
  months: PartialMonth[];
  year?: number;
  /** Planlagte/lagrede innlegg (hentes av forelderen). */
  scheduled: ScheduledPost[];
  /** Bedriftsnavn + logo til forhåndsvisningen. */
  business: BusinessIdentity;
  /** Åpne AI-drilldown for et innlegg på en gitt dato. */
  onComposePost: (post: GeneratePostRequest, isoDate: string) => void;
  /** Be forelderen hente på nytt (etter manuelt innlegg / sletting). */
  onChanged: () => void;
  /** Hvilken måned som vises (kontrollert, så «Oversikt» kan hoppe hit). */
  monthIndex: number;
  onMonthIndexChange: (index: number) => void;
}

const WEEKDAYS = ["Ma", "Ti", "On", "To", "Fr", "Lø", "Sø"];

const withHash = (tag: string) => (tag.startsWith("#") ? tag : `#${tag}`);

interface IdeaPost {
  channel: string;
  idea: string;
  type?: string;
  week: number;
  /** Utledet ISO-dato forslaget ligger på i kalenderen. */
  isoDate: string;
}

function formatLongDate(iso: string): string {
  const p = parseISODate(iso);
  if (!p) return "";
  return new Intl.DateTimeFormat("nb-NO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(p.year, p.month - 1, p.day));
}

/**
 * Innholdskalender: én måned av gangen som et ekte rutenett. Viser BÅDE de
 * lagrede/planlagte innleggene (kanal-fargede, på sin dato) og årshjul-forslagene
 * (lysere). Trykk på en dag → opprett (AI/manuelt). Trykk på et forslag → lag
 * ferdig innlegg. Trykk på et lagret innlegg → se/kopier/slett.
 */
export function PlannerCalendar({
  months,
  year,
  scheduled,
  business,
  onComposePost,
  onChanged,
  monthIndex,
  onMonthIndexChange,
}: PlannerCalendarProps) {
  const [dayComposerDate, setDayComposerDate] = useState<string | null>(null);
  const [detail, setDetail] = useState<ScheduledPost | null>(null);
  const [detailVariants, setDetailVariants] = useState(false);
  // Innlegg som er slettet, men som fortsatt kan angres (skjules imens).
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const scheduleDelete = useUndoableDelete();

  const safeIndex = Math.min(
    Math.max(monthIndex, 0),
    Math.max(months.length - 1, 0)
  );
  const month = months[safeIndex];
  // Året hører til måneden — årshjulet ruller 12 måneder over årsskiftet.
  const calYear = planMonthYear(month, { year });
  const monthNum = month?.month ?? safeIndex + 1;
  const daysInMonth = countDaysInMonth(calYear, monthNum);

  const visibleScheduled = useMemo(
    () => scheduled.filter((p) => !hiddenIds.has(p.id)),
    [scheduled, hiddenIds]
  );

  // Kanalene planen faktisk bruker, mest brukt først — så «nytt innlegg» på en
  // dag foreslår en av dem (før: alltid LinkedIn, også i en plan for Facebook
  // og Instagram).
  const planChannels = useMemo(() => {
    const counts = new Map<ChannelKey, number>();
    for (const m of months) {
      for (const post of m.posts ?? []) {
        const key = normalizeChannel(post?.channel);
        if (key === "other") continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => key);
  }, [months]);

  const openDetail = (post: ScheduledPost) => {
    setDetailVariants(false);
    setDetail(post);
  };

  // Forslag (fra årshjulet) gruppert på utledet dag.
  const ideasByDay = useMemo(() => {
    const map = new Map<number, IdeaPost[]>();
    const posts = month?.posts ?? [];
    // Flere forslag i samme uke spres utover uka i stedet for å stables på én dag.
    const slots = weekSlots(posts);
    for (const [i, post] of posts.entries()) {
      if (!post?.idea) continue;
      const week = post.week ?? 1;
      const day = deriveDay(week, slots[i], daysInMonth);
      const list = map.get(day) ?? [];
      list.push({
        channel: post.channel ?? "",
        idea: post.idea,
        type: post.type ?? undefined,
        week,
        isoDate: toISODate(calYear, monthNum, day),
      });
      map.set(day, list);
    }
    return map;
  }, [month, daysInMonth, calYear, monthNum]);

  // Planlagte innlegg i denne måneden, gruppert på dag.
  const scheduledByDay = useMemo(() => {
    const map = new Map<number, ScheduledPost[]>();
    for (const post of visibleScheduled) {
      const p = parseISODate(post.result?.scheduledDate ?? null);
      if (!p || p.year !== calYear || p.month !== monthNum) continue;
      const list = map.get(p.day) ?? [];
      list.push(post);
      map.set(p.day, list);
    }
    return map;
  }, [visibleScheduled, calYear, monthNum]);

  // Idéer som allerede er gjort om til lagrede innlegg denne måneden — så vi
  // ikke viser både forslaget OG det ferdige innlegget (dobbelt opp).
  const scheduledIdeaSet = useMemo(() => {
    const set = new Set<string>();
    for (const post of visibleScheduled) {
      const p = parseISODate(post.result?.scheduledDate ?? null);
      if (!p || p.year !== calYear || p.month !== monthNum) continue;
      const idea = post.result?.idea?.trim().toLowerCase();
      if (idea) set.add(idea);
    }
    return set;
  }, [visibleScheduled, calYear, monthNum]);

  // Kanaler i bruk denne måneden — til fargeforklaringen.
  const usedChannels = useMemo(() => {
    const set = new Set<string>();
    for (const post of visibleScheduled) {
      const p = parseISODate(post.result?.scheduledDate ?? null);
      if (!p || p.year !== calYear || p.month !== monthNum) continue;
      set.add(normalizeChannel(post.result?.channel));
    }
    return [...set];
  }, [visibleScheduled, calYear, monthNum]);

  const leadingBlanks = (new Date(calYear, monthNum - 1, 1).getDay() + 6) % 7;

  if (!month) return null;

  const cells: (number | null)[] = [
    ...Array(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  // Måneds-info (lå tidligere i en egen modal) — vises nå under kalenderen.
  const monthTips = (month.tips ?? []).filter((t): t is string => Boolean(t));
  const monthKeyDates = (month.keyDates ?? []).filter(
    (kd): kd is NonNullable<typeof kd> => Boolean(kd?.event)
  );

  const deleteDetail = () => {
    if (!detail) return;
    const post = detail;
    const setHidden = (hidden: boolean) =>
      setHiddenIds((ids) => {
        const next = new Set(ids);
        if (hidden) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
    scheduleDelete({
      key: post.id,
      message: "Innlegget er slettet",
      errorMessage: "Kunne ikke slette innlegget",
      hide: () => {
        setHidden(true);
        setDetail(null);
      },
      restore: () => setHidden(false),
      commit: (api) => api.toolResult.delete.mutate({ id: post.id }),
      onCommitted: onChanged,
    });
  };

  // Ett forslag → åpne AI-drilldown på datoen det ligger på.
  const composeIdea = (idea: IdeaPost) =>
    onComposePost(
      {
        channel: idea.channel,
        idea: idea.idea,
        type: idea.type,
        monthName: month.monthName ?? undefined,
      },
      idea.isoDate
    );

  // Mobil-listevisningen: bare dagene som har noe, i datorekkefølge.
  const agendaDays = cells
    .filter((d): d is number => d !== null)
    .filter(
      (d) =>
        (scheduledByDay.get(d)?.length ?? 0) > 0 ||
        (ideasByDay.get(d) ?? []).some(
          (idea) => !scheduledIdeaSet.has(idea.idea.trim().toLowerCase())
        )
    );
  // «Nytt innlegg» på mobil: i dag hvis vi er i denne måneden, ellers den 1.
  const today = new Date();
  const firstOpenDay =
    today.getFullYear() === calYear && today.getMonth() + 1 === monthNum
      ? today.getDate()
      : 1;

  const copyDetail = async () => {
    const r = detail?.result;
    if (!r?.caption) return;
    const tags =
      r.hashtags && r.hashtags.length > 0
        ? `\n\n${r.hashtags.map(withHash).join(" ")}`
        : "";
    try {
      await navigator.clipboard.writeText(`${r.caption}${tags}`);
      toast("Innlegget er kopiert");
    } catch {
      toast.error("Kunne ikke kopiere");
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-lg">
              {month.monthName}{" "}
              <span className="text-muted-foreground">{calYear}</span>
            </p>
            {month.theme && (
              <p className="text-muted-foreground text-sm">{month.theme}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onMonthIndexChange(Math.max(0, safeIndex - 1))}
              disabled={safeIndex === 0}
              aria-label="Forrige måned"
            >
              <Icon name="chevron-left" className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                onMonthIndexChange(Math.min(months.length - 1, safeIndex + 1))
              }
              disabled={safeIndex >= months.length - 1}
              aria-label="Neste måned"
            >
              <Icon name="chevron-right" className="size-5" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {/* Mobil: en liste over dagene med innhold. Rutenettet ga 41 px brede
            celler som ikke lot seg lese på en telefon. */}
        <div className="space-y-2 sm:hidden">
          {agendaDays.length === 0 && (
            <p className="rounded-xl border border-dashed p-4 text-center text-muted-foreground text-sm">
              Ingenting planlagt denne måneden ennå.
            </p>
          )}
          {agendaDays.map((day) => {
            const isoDate = toISODate(calYear, monthNum, day);
            const dayScheduled = scheduledByDay.get(day) ?? [];
            const dayIdeas = (ideasByDay.get(day) ?? []).filter(
              (idea) => !scheduledIdeaSet.has(idea.idea.trim().toLowerCase())
            );
            return (
              <div key={day} className="rounded-xl border p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="font-medium text-sm first-letter:uppercase">
                    {formatLongDate(isoDate)}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setDayComposerDate(isoDate)}
                    aria-label={`Nytt innlegg ${formatLongDate(isoDate)}`}
                  >
                    <Icon name="plus" className="size-4" />
                  </Button>
                </div>
                <div className="space-y-1.5">
                  {dayScheduled.map((post) => {
                    const meta = channelMeta(post.result?.channel);
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => openDetail(post)}
                        className={cn(
                          "flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-sm",
                          meta.chip
                        )}
                      >
                        <span
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            meta.dot
                          )}
                        />
                        <span>
                          <span className="block font-medium text-xs">
                            {meta.label}
                          </span>
                          {post.result?.idea ??
                            post.result?.caption ??
                            "Innlegg"}
                        </span>
                      </button>
                    );
                  })}
                  {dayIdeas.map((idea) => (
                    <button
                      key={`${idea.channel}-${idea.idea}`}
                      type="button"
                      onClick={() => composeIdea(idea)}
                      className="flex w-full items-start gap-2 rounded-lg border border-dashed px-2.5 py-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-primary/5"
                    >
                      <Icon
                        name="sparkles"
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                      />
                      <span>
                        <span className="block font-medium text-muted-foreground text-xs">
                          Forslag · {idea.channel}
                        </span>
                        {idea.idea}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            className="w-full gap-2"
            onClick={() =>
              setDayComposerDate(toISODate(calYear, monthNum, firstOpenDay))
            }
          >
            <Icon name="plus" className="size-4" />
            Nytt innlegg i {month.monthName}
          </Button>
        </div>

        <div className="hidden sm:block">
          {/* Ukedag-rad */}
          <div className="mb-1 grid grid-cols-7 gap-1">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="py-1 text-center font-medium text-muted-foreground text-xs"
              >
                {d}
              </div>
            ))}
          </div>

          {/* Dag-rutenett */}
          <motion.div
            key={safeIndex}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-7 gap-1"
          >
            {cells.map((day, i) => {
              if (day === null) {
                return (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: faste ledende tomceller
                    key={`blank-${i}`}
                    className="min-h-24 rounded-md"
                  />
                );
              }
              const dayScheduled = scheduledByDay.get(day) ?? [];
              // Skjul forslag som allerede er gjort om til et lagret innlegg.
              const dayIdeas = (ideasByDay.get(day) ?? []).filter(
                (idea) => !scheduledIdeaSet.has(idea.idea.trim().toLowerCase())
              );
              const isoDate = toISODate(calYear, monthNum, day);
              const hasContent = dayIdeas.length > 0 || dayScheduled.length > 0;
              const weekday = (leadingBlanks + day - 1) % 7;
              const isWeekend = weekday >= 5;

              return (
                <div
                  key={day}
                  // biome-ignore lint/a11y/useSemanticElements: cellen inneholder egne knapper — <button> ville gitt nested buttons (ugyldig HTML)
                  role="button"
                  tabIndex={0}
                  onClick={() => setDayComposerDate(isoDate)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDayComposerDate(isoDate);
                    }
                  }}
                  className={cn(
                    "group min-h-24 cursor-pointer rounded-md border p-1.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    hasContent
                      ? "bg-primary/5"
                      : isWeekend
                        ? "bg-muted/40"
                        : "bg-card"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "text-xs",
                        hasContent
                          ? "font-semibold text-primary"
                          : "text-muted-foreground"
                      )}
                    >
                      {day}
                    </span>
                    <span className="flex items-center gap-0.5 text-primary opacity-0 transition-opacity group-hover:opacity-100">
                      <Icon name="plus" className="size-3" />
                    </span>
                  </div>

                  <div className="mt-1 space-y-1">
                    {/* Lagrede/planlagte innlegg (kanal-farget, solid) */}
                    {dayScheduled.map((post) => {
                      const meta = channelMeta(post.result?.channel);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetail(post);
                          }}
                          className={cn(
                            "flex w-full items-start gap-1 rounded border px-1 py-0.5 text-left text-xs leading-tight transition hover:brightness-95",
                            meta.chip
                          )}
                          title={`${post.result?.channel ?? ""} — trykk for å se, kopiere eller slette`}
                        >
                          <span
                            className={cn(
                              "mt-1 size-1.5 shrink-0 rounded-full",
                              meta.dot
                            )}
                          />
                          <span className="line-clamp-2 font-medium">
                            {post.result?.idea ??
                              post.result?.caption ??
                              "Innlegg"}
                          </span>
                        </button>
                      );
                    })}

                    {/* Forslag fra årshjulet (stiplet — trykk for å lage innlegg) */}
                    {dayIdeas.map((idea) => (
                      <button
                        key={`${idea.channel}-${idea.idea}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          composeIdea(idea);
                        }}
                        className="flex w-full items-start gap-1 rounded border border-dashed border-muted-foreground/30 bg-background/60 px-1 py-0.5 text-left text-muted-foreground text-xs leading-tight transition-colors hover:border-primary/50 hover:bg-primary/5 hover:text-foreground"
                        title={`Forslag · ${idea.channel}: ${idea.idea} — trykk for å lage innlegget`}
                      >
                        <Icon
                          name="sparkles"
                          className="mt-px size-2.5 shrink-0 text-primary"
                        />
                        <span className="line-clamp-2">{idea.idea}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </motion.div>
        </div>

        {/* Fargeforklaring + hjelp */}
        <div className="mt-4 flex flex-wrap items-center justify-start gap-x-4 gap-y-1.5 border-t pt-3 text-muted-foreground text-xs">
          {usedChannels.map((key) => (
            <span key={key} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "size-2 rounded-full",
                  CHANNEL_META[key as keyof typeof CHANNEL_META].dot
                )}
              />
              {CHANNEL_META[key as keyof typeof CHANNEL_META].label}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <Icon name="sparkles" className="size-3 text-primary" />
            Forslag fra årshjulet
          </span>
        </div>
        <p className="mt-2 text-muted-foreground text-xs">
          <span className="sm:hidden">
            Trykk på et forslag for å lage innlegget, eller + for et nytt.
          </span>
          <span className="hidden sm:inline">
            Trykk på en dag for å lage et innlegg — eller på et forslag for å
            fylle det ut.
          </span>
        </p>

        {/* Måneds-info: viktige datoer + tips (lå før i en egen modal) */}
        {(monthKeyDates.length > 0 || monthTips.length > 0) && (
          <div className="mt-5 grid gap-5 border-t pt-5 sm:grid-cols-2">
            {monthKeyDates.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 font-semibold text-sm">
                  <Icon name="calendar" className="size-4 text-primary" />
                  Viktige datoer
                </h4>
                <ul className="space-y-2">
                  {monthKeyDates.map((kd) => (
                    <li key={`${kd.date}-${kd.event}`} className="text-sm">
                      <span className="font-medium text-primary">
                        {kd.date}
                      </span>{" "}
                      {kd.event}
                      {kd.contentIdea && (
                        <span className="mt-0.5 block text-muted-foreground text-xs">
                          {kd.contentIdea}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {monthTips.length > 0 && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 font-semibold text-sm">
                  <Icon name="lightbulb" className="size-4 text-primary" />
                  Tips for måneden
                </h4>
                <ul className="space-y-1.5">
                  {monthTips.map((tip) => (
                    <li
                      key={tip}
                      className="flex items-start gap-2 text-muted-foreground text-sm"
                    >
                      <span className="text-primary">•</span>
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {/* Opprett på en dag */}
      {dayComposerDate && (
        <DayComposer
          isoDate={dayComposerDate}
          onClose={() => setDayComposerDate(null)}
          onCreateAI={onComposePost}
          onSaved={onChanged}
          channels={planChannels}
        />
      )}

      {/* Detalj for et lagret innlegg */}
      <Dialog
        open={detail !== null}
        onOpenChange={(o) => {
          if (!o) setDetail(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>Innlegg</DialogTitle>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge
                    variant="outline"
                    size="sm"
                    className={channelMeta(detail.result?.channel).chip}
                  >
                    {detail.result?.channel ?? "Kanal"}
                  </Badge>
                  {detail.result?.scheduledDate && (
                    <span className="flex items-center gap-1 text-muted-foreground text-xs capitalize">
                      <Icon name="calendar" className="size-3.5" />
                      {formatLongDate(detail.result.scheduledDate)}
                    </span>
                  )}
                  {detail.result?.source === "manual" && (
                    <Badge variant="muted" size="sm">
                      Manuelt
                    </Badge>
                  )}
                </div>
              </DialogHeader>

              <div className="space-y-4">
                {detail.result?.caption && (
                  <PostPreview
                    channel={detail.result.channel ?? ""}
                    caption={detail.result.caption}
                    hashtags={detail.result.hashtags}
                    businessName={business.name}
                    logoUrl={business.logoUrl}
                  />
                )}
                {detail.result?.imageTip && (
                  <p className="flex items-start gap-1.5 text-muted-foreground text-sm">
                    <Icon
                      name="image"
                      className="mt-0.5 size-3.5 shrink-0 text-primary"
                    />
                    {detail.result.imageTip}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={copyDetail} className="gap-2">
                    <Icon name="copy" className="size-4" />
                    Kopier
                  </Button>
                  {detail.result?.caption && (
                    <Button
                      variant="outline"
                      onClick={() => setDetailVariants((v) => !v)}
                      className="gap-2"
                    >
                      <Icon name="share" className="size-4" />
                      {detailVariants ? "Skjul kanaler" : "Andre kanaler"}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={deleteDetail}
                    aria-label="Slett innlegget"
                    className="ml-auto text-muted-foreground hover:text-destructive"
                  >
                    <Icon name="trash" className="size-4" />
                  </Button>
                </div>

                {detailVariants && detail.result?.caption && (
                  <ChannelVariants
                    caption={detail.result.caption}
                    sourceChannel={detail.result.channel ?? ""}
                    idea={detail.result.idea}
                  />
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
