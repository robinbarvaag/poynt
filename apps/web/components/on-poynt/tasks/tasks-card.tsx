"use client";

import { trpc } from "@/lib/on-poynt/trpc";
import { positionOf, reinsert } from "@/lib/on-poynt/undoable-delete";
import { useUndoableDelete } from "@/lib/on-poynt/use-undoable-delete";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Skeleton,
  Text,
  cn,
  toast,
} from "@poynt/ui";
import { Icon } from "@poynt/ui/icons";
import Link from "next/link";
import { useEffect, useState } from "react";

// Lett type — trpc serialiserer datoer til string, og vi viser dem ikke.
interface Task {
  id: string;
  title: string;
  category: string | null;
  source: string;
  done: boolean;
  createdAt: Date | string;
}

const taskKey = (t: Task) => t.id;

/**
 * Oppgaver du har lagt inn selv ligger øverst, nyeste først; resten beholder
 * rekkefølgen fra verktøyet som laget dem. Samme regel ved innlegging og etter
 * omlasting — før hoppet en ny oppgave fra toppen til midt i lista.
 */
function orderTasks(tasks: Task[]): Task[] {
  const manual = tasks
    .filter((t) => t.source === "manual")
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  return [...manual, ...tasks.filter((t) => t.source !== "manual")];
}

/**
 * «Dine oppgaver» — det delte gjøremåls-lageret samlet på dashbordet. Oppgaver
 * kommer enten fra verktøyene (f.eks. markedsplanen) eller legges til manuelt
 * her. Limet som binder verktøyene sammen.
 */
interface TasksCardProps {
  /** Markedsplanen er påskrudd — den er kilden til de fleste oppgavene. */
  hasMarketingPlan?: boolean;
  /** Årshjulet er påskrudd — neste steg når alle oppgavene er gjort. */
  hasYearWheel?: boolean;
}

/** Hvor mange åpne oppgaver som vises før «Vis flere». */
const VISIBLE_TASKS = 5;

export function TasksCard({
  hasMarketingPlan = true,
  hasYearWheel = true,
}: TasksCardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await trpc.task.list.query({ status: "all" });
        if (active) setTasks(orderTasks(rows));
      } catch {
        if (active) toast.error("Kunne ikke hente oppgavene.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const open = tasks.filter((t) => !t.done);
  // En markedsplan gir fort 15 oppgaver. Vis de første — resten er ett klikk
  // unna — så dashbordet ikke drukner i en lang liste.
  const visibleOpen = showAll ? open : open.slice(0, VISIBLE_TASKS);
  const hiddenCount = open.length - visibleOpen.length;
  const done = tasks.filter((t) => t.done);
  const total = tasks.length;
  const doneCount = done.length;

  const toggle = async (task: Task) => {
    // Optimistisk — flipp lokalt, rull tilbake ved feil.
    setTasks((xs) =>
      xs.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
    );
    try {
      await trpc.task.toggle.mutate({ id: task.id });
    } catch {
      setTasks((xs) =>
        xs.map((t) => (t.id === task.id ? { ...t, done: task.done } : t))
      );
      toast.error("Kunne ikke oppdatere oppgaven.");
    }
  };

  // Sletting med «Angre» — oppgaven forsvinner med en gang, men slettes
  // først når toasten går ut (eller kortet forsvinner).
  const scheduleDelete = useUndoableDelete();
  const remove = (task: Task) => {
    const position = positionOf(tasks, task.id, taskKey);
    scheduleDelete({
      key: task.id,
      message: "Oppgaven er slettet",
      errorMessage: "Kunne ikke slette oppgaven.",
      hide: () => setTasks((xs) => xs.filter((t) => t.id !== task.id)),
      restore: () => setTasks((xs) => reinsert(xs, task, position, taskKey)),
      commit: (api) => api.task.remove.mutate({ id: task.id }),
    });
  };

  const add = async () => {
    const value = title.trim();
    if (!value) return;
    setAdding(true);
    try {
      const created = await trpc.task.add.mutate({ title: value });
      if (created) setTasks((xs) => orderTasks([created, ...xs]));
      setTitle("");
    } catch {
      toast.error("Kunne ikke legge til oppgaven.");
    } finally {
      setAdding(false);
    }
  };

  const renderTask = (task: Task) => (
    <li key={task.id} className="group flex items-start gap-3">
      <Checkbox
        id={`task-${task.id}`}
        size="sm"
        checked={task.done}
        onCheckedChange={() => toggle(task)}
        className="mt-0.5 shrink-0"
      />
      {/* Tittel og badge ligger side om side — gjennomstreking treffer KUN
          tittelen, ikke badgen. */}
      <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <label
          htmlFor={`task-${task.id}`}
          className={cn(
            "cursor-pointer text-sm leading-snug",
            task.done && "text-muted-foreground line-through"
          )}
        >
          {task.title}
        </label>
        {task.category && (
          <Badge variant="muted" size="sm">
            {task.category}
          </Badge>
        )}
      </div>
      <button
        type="button"
        onClick={() => remove(task)}
        aria-label="Slett oppgaven"
        className="mt-0.5 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <Icon name="x" className="size-4" />
      </button>
    </li>
  );

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Icon name="check-circle" className="size-5 text-primary" />
            Dine oppgaver
          </CardTitle>
          {total > 0 && (
            <span className="text-muted-foreground text-sm">
              {doneCount} av {total} fullført
            </span>
          )}
        </div>
        {total > 0 && (
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full w-full bg-primary transition-transform duration-200 ease-soft"
              style={{
                transform: `translateX(-${100 - (total ? (doneCount / total) * 100 : 0)}%)`,
              }}
            />
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-5/6" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : (
          <>
            {open.length > 0 ? (
              <>
                <ul className="space-y-2.5">{visibleOpen.map(renderTask)}</ul>
                {open.length > VISIBLE_TASKS && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-ml-2 gap-1.5 text-muted-foreground"
                    aria-expanded={showAll}
                    onClick={() => setShowAll((v) => !v)}
                  >
                    <Icon
                      name="chevron-down"
                      className={cn("size-4", showAll && "rotate-180")}
                    />
                    {showAll ? "Vis færre" : `Vis ${hiddenCount} til`}
                  </Button>
                )}
              </>
            ) : (
              total === 0 && (
                <Text variant="muted" customStyles="text-sm">
                  {hasMarketingPlan
                    ? "Ingen oppgaver ennå. Lag en markedsplan, eller legg til en oppgave under."
                    : "Ingen oppgaver ennå. Legg til den første under."}
                </Text>
              )
            )}

            {open.length === 0 && total > 0 && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-center">
                <Icon
                  name="check-circle"
                  className="mx-auto mb-2 size-7 text-primary"
                />
                <p className="font-medium text-sm">
                  Alt er gjort — bra jobba! 🎉
                </p>
                {hasYearWheel && (
                  <>
                    <p className="mt-1 text-muted-foreground text-sm">
                      Klar for neste steg? Planlegg innholdet for året i
                      årshjulet.
                    </p>
                    <Button asChild size="sm" className="mt-3 gap-2">
                      <Link href="/on-poynt/verktoy/arsplanlegger">
                        <Icon name="calendar-days" className="size-4" />
                        Til årshjulet
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            )}

            {/* Fullførte — den delte Accordion-komponenten (sammenleggbart) */}
            {done.length > 0 && (
              <Accordion type="single" collapsible className="border-t">
                <AccordionItem value="fullfort" className="border-b-0">
                  <AccordionTrigger className="py-3 text-muted-foreground text-xs hover:no-underline">
                    {done.length} fullført
                  </AccordionTrigger>
                  <AccordionContent className="pb-0">
                    <ul className="space-y-2.5">{done.map(renderTask)}</ul>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}

            {/* Legg til */}
            <div className="flex gap-2 pt-1">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add();
                  }
                }}
                placeholder="Legg til en oppgave …"
                disabled={adding}
              />
              <Button
                onClick={add}
                disabled={adding || !title.trim()}
                size="icon"
                aria-label="Legg til oppgave"
              >
                <Icon name="plus" className="size-4" />
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
