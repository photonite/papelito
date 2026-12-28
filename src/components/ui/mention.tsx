"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { mentionKey, mentionLabel, type Mention, type Resolved } from "@/lib/mentions";
import type { Candidates } from "@/lib/mention-options";

const MentionsContext = createContext<Resolved>({});
const CandidatesContext = createContext<Candidates | null>(null);

/** What the mentions on this page show the viewer, as the server resolved them, and whom and what they can mention here. */
export function MentionsProvider({ value, candidates = null, children }: { value: Resolved; candidates?: Candidates | null; children: React.ReactNode }) {
  return <MentionsContext value={value}><CandidatesContext value={candidates}>{children}</CandidatesContext></MentionsContext>;
}

export const useMentions = () => useContext(MentionsContext);
/** Null where nothing can be mentioned. */
export const useMentionCandidates = () => useContext(CandidatesContext);

export function MentionChip({ mention }: { mention: Mention }) {
  const resolved = useMentions();
  const t = useTranslations("mentions");
  const shown = resolved[mentionKey(mention)];
  const label = mentionLabel(mention, resolved, t);
  const chip = "inline-flex max-w-full items-baseline gap-1 rounded-md px-1 align-baseline font-medium";
  if (shown?.state === "person")
    return (
      <bdi data-testid="mention" data-mention={mention.kind} aria-label={t("person", { name: label })} className={`${chip} bg-black/5 dark:bg-white/10`}>
        {/* A picture (photo or animal), never text that would be part of what gets copied. */}
        {shown.avatar && <span aria-hidden className="self-center"><Avatar name={label} url={shown.avatar} size={16} /></span>}@{label}
      </bdi>
    );
  if (shown?.state === "card")
    return (
      <Link href={`/t/${mention.id}`} scroll={false} data-testid="mention" data-mention="c" data-color={shown.color ?? undefined}
        aria-label={t("card", { title: label })} className={`${chip} bg-(--note) underline decoration-dotted underline-offset-2 shadow-sm`}>
        <bdi>#{label}</bdi>
      </Link>
    );
  return (
    <bdi data-testid="mention" data-mention={mention.kind} className={`${chip} bg-black/5 italic opacity-80 dark:bg-white/10`}>
      {mention.kind === "c" ? "#" : "@"}{label}
    </bdi>
  );
}
