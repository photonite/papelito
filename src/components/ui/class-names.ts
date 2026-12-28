// Class strings that mean the same thing wherever they are used. Layout utilities stay inline.

/** A thin upright line between groups of tools. */
export const toolDivider = "mx-1.5 h-5 w-px bg-current/25";
/** The handwritten heading over the choices in a menu. */
export const menuHeading = "px-2 pb-1 font-hand text-base note-muted";
/** A small count beside a glyph: comments, attachments, subtasks. */
export const smallCount = "shrink-0 text-xs whitespace-nowrap tabular-nums";
/** A full-width line of a menu: an icon and its name. */
export const menuRow = "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-start hover:bg-foreground/[0.07]";
/**
 * A panel opened on a card (people, reminders, an email's step, assigning): solid, so the paper's pattern never shows
 * through behind its text. Mostly the plain surface, tinted with the card's color, lifted by a line and a shadow.
 */
export const cardSection = "rounded-xl border border-foreground/15 bg-[color-mix(in_oklab,var(--note,var(--surface))_var(--panel-mix),var(--surface))]";
export const cardPanel = `${cardSection} border-foreground/25 shadow-[2px_4px_12px_rgb(0_0_0/0.14)]`;
