"use client";

import { useTranslations } from "next-intl";
import { hasStatus, type Kind } from "@/lib/todos/kinds";
import type { Todo } from "@/lib/todos/view";
import { iconButton } from "@/components/ui/buttons";
import { menuRow } from "@/components/ui/class-names";
import { LeaveGlyph, MoreGlyph } from "@/components/ui/glyphs";
import { Icon } from "@/components/ui/icon";
import { Picker } from "@/components/ui/picker";
import { ExportButton } from "@/components/transfer/export-panel";
import { BoardMenu } from "./card-tools";
import { SendMenu } from "./send-menu";

type Boards = Omit<Parameters<typeof BoardMenu>[0], "todoId" | "from">;

/**
 * Everything on a card's toolbar but its style, in one menu: the boards it is on, converting it to the other kind, sending, exporting, and deleting or
 * leaving it. Each row that has a panel opens it in place of the menu; deleting and leaving ask on the toolbar, as they did there.
 */
export function CardMoreMenu({ card, subItems, viewingBoard, boards, kind, departure }: {
  card: Todo; subItems: Todo[]; viewingBoard: string | null;
  /** Null for a card held by another, which is on the boards of the card at the top. */
  boards: Boards | null;
  /** Null for those who may not change the card's kind. */
  kind: { change: (kind: Kind) => void } | null;
  departure: { deletable: boolean; member: boolean; disabled: boolean; choose: (mode: "delete" | "leave") => void };
}) {
  const t = useTranslations("boards");
  const todoT = useTranslations("todo");
  const menu = `more-card-${card.id}`;
  const from = { menu, anchor: `--${menu}` };
  const hide = () => document.getElementById(menu)?.hidePopover();
  const { deletable, member } = departure;
  const other: Kind = hasStatus(card.kind) ? "note" : "todo";
  return (
    <>
      <button type="button" popoverTarget={menu} style={{ anchorName: from.anchor } as React.CSSProperties} className={iconButton} aria-label={t("moreActions")} data-tooltip={t("moreActions")} data-testid="card-more">
        <MoreGlyph className="size-8" />
      </button>
      <Picker id={menu} data-testid="card-more-menu" className="style-menu near-button note paper min-w-[15rem] p-2">
        {boards && <BoardMenu todoId={card.id} {...boards} from={from} />}
        {kind && (
          <button type="button" className={menuRow} data-testid="kind-button" onClick={() => { hide(); kind.change(other); }}>
            <Icon e={other === "todo" ? "☑️" : "📝"} />
            {todoT(other === "todo" ? "convertToTodo" : "convertToNote")}
          </button>
        )}
        <SendMenu card={card} subItems={subItems} from={from} />
        <ExportButton scope="card" id={card.id} board={viewingBoard} panel={`export-${card.id}`} row mono={false} from={from} />
        {(deletable || member) && (
          <button type="button" className={menuRow} disabled={departure.disabled} data-testid={deletable ? "delete-card" : "leave-card"} onClick={() => { hide(); departure.choose(deletable ? "delete" : "leave"); }}>
            {deletable ? <Icon e="🗑️" /> : <LeaveGlyph className="size-6 rtl:-scale-x-100" />}
            {todoT(deletable ? "deleteTodo" : "leaveTodo")}
          </button>
        )}
      </Picker>
    </>
  );
}
