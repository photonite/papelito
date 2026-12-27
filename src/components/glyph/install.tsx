/** Install: an arrow coming down into a phone, in the text's own colour, like the menu's other rows. */
export const InstallGlyph = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 72 72" aria-hidden className={className ?? "size-5"} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="20" y="8" width="32" height="56" rx="5" />
    <path d="M32 57h8" />
    <path d="M36 20v22M27 34l9 9 9-9" />
  </svg>
);
