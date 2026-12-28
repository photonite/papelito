"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cardSection } from "@/components/ui/class-names";
import { intlTag } from "@/i18n/translate";
import { occurrenceScope, sendOccurrence, sendOccurrenceCard } from "@/lib/form-operations/todo-status-client";
import { hasStatus } from "@/lib/todos/kinds";
import { currentDate, serverToday } from "@/lib/todos/order";
import { addDays, describeRepeat, fallsOn, nextOn, prevOn, type OccurrenceState } from "@/lib/todos/repeat";
import type { Todo } from "@/lib/todos/view";
import { useBackgroundSave } from "@/components/saving/use-background-save";
import { smallIconButton } from "@/components/ui/buttons";

// Small on a wide screen, still a full touch target on a phone.
const step = `${smallIconButton} max-sm:!size-11 max-sm:before:!inset-1.5`;
import { Icon } from "@/components/ui/icon";
import { Rich } from "@/components/ui/rich";

/** An occurrence that has a card of its own: what was written in it, and the cards it holds. */
export type KeptOccurrence = { date: string; id: string; description: string | null; items: Pick<Todo, "id" | "title" | "kind" | "status">[] };

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const subscribe = () => () => {};

/**
 * The occurrences of a series, one at a time: the current one first, with steps to the ones before and after. Nothing is
 * stored for a date until it is marked, or written in, which opens the card for that date.
 */
export function SeriesStepper({ todo, kept }: { todo: Todo; kept: KeptOccurrence[] }) {
  const t = useTranslations("series");
  const repeatT = useTranslations("repeat");
  const ops = useTranslations("formOperations");
  const tag = intlTag(useLocale());
  const locale = useLocale();
  const router = useRouter();
  const save = useBackgroundSave();
  const today = useSyncExternalStore(subscribe, localToday, () => null) ?? serverToday();
  const rule = todo.repeat!, start = todo.due_date!;
  const states = new Map<string, OccurrenceState>(todo.occurrences.map((o) => [o.date, o.state]));
  const keptDates = [...new Set([...states.keys(), ...kept.map((k) => k.date)])].sort();
  // Until a date is stepped to, the current one is shown, worked out again once the browser's own day is known.
  // An ended series opens on its last occurrence, or the last one kept.
  const [picked, setSelected] = useState<string | null>(null);
  const selected = picked ?? currentDate(todo, today) ?? prevOn(rule, start, today) ?? keptDates.at(-1) ?? start;
  const [pending, setPending] = useState<OccurrenceState | "card" | "clear" | null>(null);

  const before = [prevOn(rule, start, addDays(selected, -1)), keptDates.filter((d) => d < selected).at(-1)].filter(Boolean).sort().at(-1);
  const after = [nextOn(rule, start, addDays(selected, 1)), keptDates.find((d) => d > selected)].filter(Boolean).sort()[0];
  const state = states.get(selected);
  const card = kept.find((k) => k.date === selected);
  const onRule = fallsOn(rule, start, selected);
  const errors = { authentication: ops("authenticationError"), rejected: ops("saveError") };
  const day = (d: string) => new Intl.DateTimeFormat(tag, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

  function mark(next: OccurrenceState | null) {
    setPending(next ?? "clear");
    save({
      scope: occurrenceScope(todo.id), order: occurrenceScope(todo.id), label: todo.title, authenticationError: errors.authentication,
      send: (token) => sendOccurrence(todo.id, selected, next, token, locale, errors),
      after: () => setPending(null),
    });
  }
  function write() {
    setPending("card");
    save({
      scope: occurrenceScope(todo.id), order: occurrenceScope(todo.id), label: todo.title, authenticationError: errors.authentication, refresh: false,
      send: (token) => sendOccurrenceCard(todo.id, selected, token, locale, errors),
      after: (result) => { setPending(null); if (result.status === "succeeded") router.push(`/t/${result.value}`); },
    });
  }

  const status = state === "done" ? t("done") : state === "skipped" ? t("skipped") : card ? t("written") : t("untouched");
  return (
    <section data-testid="series" aria-label={t("occurrences")} className={`flex flex-col gap-0.5 ${cardSection} px-2 py-1.5 text-sm`}>
      <p className="flex items-center gap-1.5 text-xs opacity-80"><Icon e="🔁" /><span>{describeRepeat(rule, repeatT, tag)}</span></p>
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" className={`${step} rtl:rotate-180`} disabled={!before} aria-label={t("prev")} data-tooltip={t("prev")} onClick={() => before && setSelected(before)}>
          <Icon e="◀️" />
        </button>
        <p aria-live="polite" className="flex min-w-0 flex-1 flex-wrap items-baseline justify-center gap-x-2 text-center">
          <span data-testid="occurrence-date" className="text-sm font-medium">{day(selected)}</span>
          <span data-testid="occurrence-state" className="text-xs opacity-70">{status}{!onRule && ` · ${t("notOnRule")}`}</span>
        </p>
        <button type="button" className={`${step} rtl:rotate-180`} disabled={!after} aria-label={t("next")} data-tooltip={t("next")} onClick={() => after && setSelected(after)}>
          <Icon e="▶️" />
        </button>
        <span className="flex items-center border-s border-foreground/15 ps-1">
        {hasStatus(todo.kind) && (onRule || state === "done") && (
          <button type="button" className={`${step} ${state === "done" ? "before:bg-foreground/10" : ""}`} aria-pressed={state === "done"} disabled={!!pending}
            aria-label={state === "done" ? t("undoDone") : t("markDone")} data-tooltip={state === "done" ? t("undoDone") : t("markDone")} onClick={() => mark(state === "done" ? null : "done")}>
            <Icon e="✅" />
          </button>
        )}
        {(onRule || state === "skipped") && (
          <button type="button" className={`${step} ${state === "skipped" ? "before:bg-foreground/10" : ""}`} aria-pressed={state === "skipped"} disabled={!!pending}
            aria-label={state === "skipped" ? t("unskip") : t("skip")} data-tooltip={state === "skipped" ? t("unskip") : t("skip")} onClick={() => mark(state === "skipped" ? null : "skipped")}>
            <Icon e="⏭️" />
          </button>
        )}
        {card ? (
          <Link href={`/t/${card.id}`} className={step} aria-label={t("open")} data-tooltip={t("open")}><Icon e="📝" /></Link>
        ) : onRule && (
          <button type="button" className={step} disabled={!!pending} aria-label={t("write")} data-tooltip={t("write")} onClick={write}><Icon e="✏️" /></button>
        )}
        </span>
      </div>
      {card && (card.description || card.items.length > 0) && (
        <div data-testid="occurrence-content" className="flex flex-col gap-1 border-t border-foreground/15 pt-2">
          {card.description && <p dir="auto" className="whitespace-pre-wrap break-words"><Rich text={card.description} /></p>}
          {card.items.length > 0 && (
            <ul className="flex flex-col">
              {card.items.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <span aria-hidden>{item.kind === "note" ? "•" : item.status === "done" ? "☑" : "☐"}</span>
                  <span dir="auto" className={item.status === "done" ? "line-through" : ""}><Rich text={item.title} /></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {keptDates.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 border-t border-foreground/15 pt-2 text-sm">
          <span className="opacity-70">{t("kept")}</span>
          {keptDates.map((d) => (
            <button key={d} type="button" aria-pressed={d === selected} className={`rounded-full border border-foreground/25 px-2 max-sm:min-h-11 ${d === selected ? "bg-foreground/10" : ""}`} onClick={() => setSelected(d)}>
              {new Intl.DateTimeFormat(tag, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
