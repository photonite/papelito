"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Rich } from "@/components/ui/rich";
import { useMentionCandidates, useMentions } from "@/components/ui/mention";
import { hasAccess, searchContacts, type Contact } from "@/lib/google-contacts/client";
import { insertPick, toEditable, toStored, triggerAt, type Pick } from "@/lib/mention-edit";
import { mentionOptions } from "@/lib/mention-options";

type Field = HTMLTextAreaElement;
type Trigger = NonNullable<ReturnType<typeof triggerAt>>;

/**
 * The mentions of a field being edited: turns stored text into what the field shows and back. `picks` is kept for as long as
 * the field is, so a label the picker put in is still known when the text is saved.
 */
export function useMentionText() {
  const resolved = useMentions();
  const t = useTranslations("mentions");
  const picks = useRef<Pick[]>([]);
  return {
    picks,
    /** Stored text as the field should show it. */
    edit: (stored: string) => {
      const { text, picks: found } = toEditable(stored, resolved, t);
      picks.current = found;
      return text;
    },
    /** The field's text as it is saved. */
    store: (text: string) => toStored(text, picks.current),
  };
}

/**
 * The list `@` and `#` open in `input`. Choosing from it is the only way a mention is made: it puts the label in, and `picks`
 * remembers what it stands for. Without anything to mention, it is not there.
 */
export function MentionPicker({ input, picks, onChange }: { input: React.RefObject<Field | null>; picks: React.RefObject<Pick[]>; onChange: (value: string) => void }) {
  const candidates = useMentionCandidates();
  const t = useTranslations("mentions");
  const id = useId();
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const [active, setActive] = useState(0);
  const [contacts, setContacts] = useState<{ query: string; found: Contact[] } | null>(null);

  const owner = !!candidates?.addresses;
  const query = trigger?.sign === "@" && owner ? trigger.query : "";
  const user = candidates?.userEmail ?? "";
  // The owner's Google contacts, when they have already let the app search them.
  useEffect(() => {
    if (!query || !user || !hasAccess(user)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchContacts(user, query, controller.signal).then((found) => setContacts({ query, found }), () => {});
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, user]);

  const options = trigger && candidates
    ? mentionOptions(trigger.sign, trigger.query, candidates, contacts?.query === query ? contacts.found : [])
    : [];
  const open = !!trigger;
  const current = Math.min(active, options.length - 1);

  // What the list does is read off the field itself, so the field keeps its own handlers.
  const state = useRef({ trigger, options, current });
  useLayoutEffect(() => { state.current = { trigger, options, current }; });
  const pick = useRef<(index: number) => void>(() => {});
  useEffect(() => {
    const el = input.current;
    if (!el || !candidates) return;
    const look = () => {
      const found = el.selectionStart === el.selectionEnd ? triggerAt(el.value, el.selectionStart ?? 0) : null;
      setTrigger((was) => (was?.start === found?.start && was?.query === found?.query && was?.sign === found?.sign ? was : found));
      setActive(0);
    };
    const choose = (index: number) => {
      const { trigger: at, options: list } = state.current;
      const option = list[index];
      if (!at || !option) return;
      const caret = el.selectionStart ?? el.value.length;
      const next = insertPick(el.value, at.start, caret, { label: option.label, token: option.token }, picks.current);
      onChange(next.text);
      setTrigger(null);
      requestAnimationFrame(() => { el.focus(); el.setSelectionRange(next.caret, next.caret); });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const { trigger: at, options: list, current: index } = state.current;
      if (!at || e.isComposing) return;
      const handled = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!list.length) return;
        handled();
        setActive((index + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length);
      } else if ((e.key === "Enter" || e.key === "Tab") && list.length) {
        handled();
        choose(index);
      } else if (e.key === "Escape") {
        // Closes the list and nothing more: the field stays open, with what was typed.
        handled();
        setTrigger(null);
      }
    };
    const onBlur = () => setTrigger(null);
    el.addEventListener("input", look);
    el.addEventListener("click", look);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("blur", onBlur);
    pick.current = choose;
    return () => {
      el.removeEventListener("input", look);
      el.removeEventListener("click", look);
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("blur", onBlur);
    };
  }, [input, candidates, picks, onChange]);

  // The field announces the list as its suggestions.
  useEffect(() => {
    const el = input.current;
    if (!el || !candidates) return;
    el.setAttribute("aria-autocomplete", "list");
    el.setAttribute("aria-controls", `${id}-list`);
    el.setAttribute("aria-expanded", String(open && options.length > 0));
    if (open && current >= 0) el.setAttribute("aria-activedescendant", `${id}-${current}`);
    else el.removeAttribute("aria-activedescendant");
  });

  if (!candidates || !open) return null;
  return (
    <div className="relative z-20 mt-1 w-full rounded-lg border border-foreground/15 bg-surface p-1 text-start text-sm shadow-md" data-testid="mention-list">
      {options.length ? (
        <ul id={`${id}-list`} role="listbox" aria-label={t(trigger.sign === "#" ? "cards" : "people")}>
          {options.map((option, i) => (
            <li
              key={option.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              data-testid="mention-option"
              // Keeps the focus, and so the editing, in the field.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick.current(i)}
              className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 py-1 ${i === current ? "bg-foreground/10" : "hover:bg-foreground/5"}`}
            >
              {trigger.sign === "#"
                ? <span aria-hidden data-color={option.color} className="size-4 shrink-0 rounded-sm bg-(--note) shadow-sm" />
                : <Avatar name={option.name} url={option.avatar ?? null} size={20} />}
              <span className="min-w-0 truncate">
                <Rich text={option.name} />
                {option.hint && <span className="block truncate text-xs opacity-70">{option.hint}</span>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="px-2 py-1 opacity-70">{t(trigger.sign === "#" ? "noCards" : "noPeople")}</p>
      )}
    </div>
  );
}
