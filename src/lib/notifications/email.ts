import { renderLayout, userText, type Action, type EmailContent } from "@/lib/email/layout";
import { formatDueDate } from "@/lib/todos/order";
import { describeNotification, type Notification } from "./copy";
import { intlTag, translatorFor } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { mentionText, type Resolved } from "@/lib/mentions";

/** What the todo looks like when the email is sent. */
export type EmailDetails = {
  color?: string;
  status?: string;
  description?: string | null;
  due_date?: string | null;
  parent?: { id: string; title: string } | null;
  subtasks?: { title: string; done: boolean }[];
  subtask_count?: number;
  comments?: { author: string; avatar?: string | null; body: string }[];
  /** What the mentions in the description and comments show the recipient. */
  mentions?: Resolved;
};

type Input = Pick<Notification, "kind" | "actor_name" | "todo_title"> &
  Partial<Pick<Notification, "comment_count" | "actor_names">> & { todo_id: string; details?: EmailDetails | null };

type Entry = { headline: string; picture?: EmailContent["picture"]; note: NonNullable<EmailContent["note"]>; main: Action; secondary?: Action };

function entryFor(n: Input, base: string, locale: Locale): Entry {
  const t = translatorFor(locale, "email");
  const notice = translatorFor(locale, "notifications");
  const open = (label: string, id = n.todo_id, step?: string): Action => ({ label, url: `${base}/t/${id}${step ? `?do=${step}` : ""}` });
  const d = n.details ?? {};
  const words = (text: string) => mentionText(text, d.mentions ?? {}, translatorFor(locale, "mentions"));
  const actor = userText(n.actor_name, 80);

  let headline = describeNotification({ ...n, actor_name: actor, actor_names: n.actor_names?.map((a) => userText(a, 80)), todo_title: userText(n.todo_title, 120) }, notice);
  let main = open(t("openTodo"));
  let secondary: Action | undefined;
  let picture: EmailContent["picture"];
  switch (n.kind) {
    case "assigned":
      headline = t("gaveOne", { actor });
      picture = "pin";
      main = open(t("takeLook"));
      if (d.status !== "in_progress" && d.status !== "done") secondary = open(t("startIt"), n.todo_id, "start");
      break;
    case "done_by_recipient":
    case "done_by_owner":
      picture = "tick";
      if (d.parent) main = open(t("seeLeft"), d.parent.id);
      else {
        main = open(t("takeLook"));
        secondary = open(t("reopen"), n.todo_id, "reopen");
      }
      break;
    case "reopened_by_owner":
      secondary = open(t("markDone"), n.todo_id, "done");
      break;
    case "commented":
    case "mentioned":
      main = open(t("reply"), n.todo_id, "reply");
      break;
    case "invite_declined":
      main = open(t("inviteElse"), n.todo_id, "share");
      break;
  }

  const subtasks = (d.subtasks ?? []).map((s) => ({ title: userText(s.title, 120), done: s.done }));
  return {
    headline,
    picture,
    note: {
      color: d.color,
      title: userText(n.todo_title, 120),
      done: d.status === "done",
      meta: [
        ...(d.parent ? [t("partOf", { title: userText(d.parent.title, 120) })] : []),
        ...(d.due_date ? [t("due", { date: formatDueDate(d.due_date, intlTag(locale)) })] : []),
      ],
      description: d.description ? userText(words(d.description), 400) : undefined,
      subtasks,
      moreSubtasks: Math.max(0, (d.subtask_count ?? 0) - subtasks.length),
      moreText: t("more", { count: Math.max(0, (d.subtask_count ?? 0) - subtasks.length) }),
      comments: (d.comments ?? []).map((c) => ({ author: userText(c.author, 80), avatar: c.avatar, body: userText(words(c.body), 280) })),
    },
    main,
    secondary,
  };
}

const unsubscribeLink = (url: string | undefined, locale: Locale): Action | undefined =>
  url ? { label: translatorFor(locale, "email")("unsubscribe"), url } : undefined;

export function renderEmail(n: Input, appUrl: string, locale: Locale = DEFAULT_LOCALE, unsubscribe?: string) {
  const entry = entryFor(n, appUrl.replace(/\/+$/, ""), locale);
  const footer = translatorFor(locale, "email")(n.kind === "reminder" ? "reminderFooter" : "footer");
  const rendered = renderLayout({ ...entry, footer, unsubscribe: unsubscribeLink(unsubscribe, locale), locale });
  return { subject: describeNotification(n, translatorFor(locale, "notifications")).replace(/[\r\n]+/g, " "), ...rendered };
}

/** Kinds with text of their own are never folded together. */
const foldable = (kind: Input["kind"]) => kind !== "commented" && kind !== "mentioned";

/**
 * One email about several notifications, newest first: the same kind by the same person on several
 * todos becomes one line with a link per todo, and the rest is grouped by todo. One notification
 * gets the usual email.
 */
export function renderGroupedEmail(rows: (Input & { id: number })[], appUrl: string, locale: Locale = DEFAULT_LOCALE, unsubscribe?: string) {
  if (rows.length === 1) return renderEmail(rows[0], appUrl, locale, unsubscribe);
  const t = translatorFor(locale, "email");
  const notice = translatorFor(locale, "notifications");
  const base = appUrl.replace(/\/+$/, "");
  const newest = [...rows].sort((a, b) => b.id - a.id);

  const todosOf = new Map<string, Set<string>>();
  for (const r of newest) if (foldable(r.kind)) {
    const key = `${r.kind}\n${r.actor_name}`;
    todosOf.set(key, (todosOf.get(key) ?? new Set()).add(r.todo_id));
  }
  const folded = new Map<string, (Input & { id: number })[]>();
  const byTodo = new Map<string, (Input & { id: number })[]>();
  for (const r of newest) {
    const key = `${r.kind}\n${r.actor_name}`;
    const into = foldable(r.kind) && todosOf.get(key)!.size > 1 ? folded : byTodo;
    const k = into === folded ? key : r.todo_id;
    into.set(k, [...(into.get(k) ?? []), r]);
  }

  const entries: { at: number; entry: NonNullable<EmailContent["entries"]>[number] }[] = [];
  for (const group of folded.values()) {
    const seen = new Set<string>();
    const links = group.filter((r) => !seen.has(r.todo_id) && seen.add(r.todo_id)).map((r) => ({ label: userText(r.todo_title, 120), url: `${base}/t/${r.todo_id}` }));
    const first = entryFor(group[0], base, locale);
    entries.push({ at: group[0].id, entry: { headline: `${first.headline} ${t("foldedMore", { count: links.length - 1 })}`, links } });
  }
  for (const group of byTodo.values()) {
    const lead = entryFor(group[0], base, locale);
    const headline = group.map((r) => entryFor(r, base, locale).headline).join(" · ");
    entries.push({ at: group[0].id, entry: { headline, note: lead.note, links: [lead.main, ...(lead.secondary ? [lead.secondary] : [])] } });
  }
  entries.sort((a, b) => b.at - a.at);

  // A reminder has no actor: an email of reminders only says so.
  const actors = [...new Set(newest.map((r) => r.actor_name).filter(Boolean))].map((a) => userText(a, 80));
  const who = actors.length === 1 ? actors[0] : actors.length === 2 ? notice("twoNames", { a: actors[0], b: actors[1] }) : notice("manyNames", { a: actors[0], count: actors.length - 1 });
  const subject = (actors.length ? t("groupSubject", { who, count: rows.length }) : t("remindersSubject", { count: rows.length })).replace(/[\r\n]+/g, " ");
  const rendered = renderLayout({
    headline: subject,
    entries: entries.map((e) => e.entry),
    main: { label: t("openApp"), url: `${base}/` },
    footer: t("footer"),
    unsubscribe: unsubscribeLink(unsubscribe, locale),
    locale,
  });
  return { subject, ...rendered };
}
