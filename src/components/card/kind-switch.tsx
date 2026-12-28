"use client";

import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icon";

type Kind = "todo" | "note";

/**
 * Whether a card is a todo or a note, as a two-part switch: both kinds named, the current one filled, so it reads as
 * "this is a todo" and not as an action. On a phone only the current kind is named, to keep it small; the other is still read out.
 */
export function KindSwitch({ value, onChange, testIds }: { value: Kind; onChange: (kind: Kind) => void; testIds?: (kind: Kind, current: boolean) => string }) {
  const t = useTranslations("form");
  return (
    <div role="group" aria-label={t("kind")} className="flex shrink-0 rounded-full bg-foreground/[0.07] p-0.5">
      {(["todo", "note"] as const).map((k) => {
        const label = t(k === "todo" ? "kindTodo" : "kindNote");
        const current = value === k;
        return (
          <button key={k} type="button" aria-pressed={current} data-tooltip={label} data-testid={testIds?.(k, current)} onClick={() => !current && onChange(k)}
            className={`flex min-h-9 items-center gap-1 rounded-full px-2.5 text-sm max-sm:min-h-10 max-sm:gap-0.5 max-sm:px-2 max-sm:text-xs ${current ? "bg-foreground/85 font-medium text-[var(--note,var(--surface))]" : "opacity-70 hover:bg-foreground/10 hover:opacity-100"}`}>
            <Icon e={k === "todo" ? "☑️" : "📝"} className={k === "note" ? "text-[15px]" : ""} />
            <span className={current ? "" : "max-sm:sr-only"}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
