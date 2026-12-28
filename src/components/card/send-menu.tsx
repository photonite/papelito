"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { intlTag } from "@/i18n/translate";
import { sendOut, type SendOutcome } from "@/lib/send/out";
import { cardText } from "@/lib/send/text";
import { deviceZone } from "@/lib/todos/zone";
import type { Todo } from "@/lib/todos/view";
import { iconButton } from "@/components/ui/buttons";
import { menuRow } from "@/components/ui/class-names";
import { ForwardGlyph } from "@/components/ui/glyphs";
import { Icon } from "@/components/ui/icon";
import { useMentions } from "@/components/ui/mention";
import { anchoredTo, Hosted, opening, Picker, type OpenedFrom } from "@/components/ui/picker";
import { Toast } from "@/components/ui/toast";
import { localToday } from "./due-date";

/** Send a copy of a card to another app, in a format chosen from its menu. Sending gives no one access to the card: that is sharing. */
export function SendMenu({ card, subItems, from }: { card: Todo; subItems: Todo[]; /** Opened from a row of this menu instead of a button of its own. */ from?: OpenedFrom }) {
  const t = useTranslations("send");
  const mentionsT = useTranslations("mentions");
  const tag = intlTag(useLocale());
  const resolved = useMentions();
  const panel = `send-${card.id}`;
  // Each outcome is its own toast; a number keeps two copies in a row from reading as one.
  const [said, setSaid] = useState<{ outcome: Extract<SendOutcome, "copied" | "failed">; n: number } | null>(null);

  function sendAsText() {
    // Built and handed over within the tap: Safari opens the share sheet only while the tap still counts.
    const text = cardText(card, subItems, { today: localToday(), zone: deviceZone(), tag, resolved, mentions: mentionsT });
    sendOut({ text }).then((outcome) => {
      if (outcome === "copied" || outcome === "failed") setSaid((s) => ({ outcome, n: (s?.n ?? 0) + 1 }));
      if (outcome !== "failed") document.getElementById(panel)?.hidePopover();
    });
  }

  return (
    <>
      <button type="button" {...opening(panel, from)} className={from ? menuRow : iconButton} aria-label={t("label")} {...(!from && { "data-tooltip": t("label") })} data-testid="send-button">
        <ForwardGlyph className="size-6" />
        {from && t("label")}
      </button>
      <Hosted from={from}>
      <Picker id={panel} style={anchoredTo(from)} data-testid="send-menu" className="style-menu near-button note paper min-w-[12rem] p-2">
        <button type="button" className={menuRow} data-testid="send-text" onClick={sendAsText}>
          <Icon e="📝" />
          {t("text")}
        </button>
      </Picker>
      {/* Outside the menu it was chosen from, which has closed by the time it shows. */}
      <Toast message={said} icon={said?.outcome === "failed" ? "⚠️" : "📋"} testid="send-toast" className="bottom-5 start-4 z-40 max-w-[calc(100vw-6.5rem)]" onClose={() => setSaid(null)}>
        {said && t(said.outcome)}
      </Toast>
      </Hosted>
    </>
  );
}
