// Send a copy of a card to another app: the forward arrow chat apps use for passing a message on. Not the paper plane, which sends an invite or a comment.
const ARROW = "M7 39C7 25 15 18.5 27 18.5V10l15 13-15 13v-8.5C18 27.5 11.5 30.5 7 39z";

export function ForwardGlyph({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={className}>
      <g transform="translate(0 1.8)">
        <path d={ARROW} fill="#2a2540" stroke="#2a2540" strokeWidth="7" strokeLinejoin="round" opacity="0.035" />
        <path d={ARROW} fill="#2a2540" stroke="#2a2540" strokeWidth="4.5" strokeLinejoin="round" opacity="0.05" />
        <path d={ARROW} fill="#2a2540" stroke="#2a2540" strokeWidth="2" strokeLinejoin="round" opacity="0.07" />
        <path d={ARROW} fill="#2a2540" opacity="0.1" />
      </g>
      <path d={ARROW} fill="#b6e3a8" />
      <path d="M27 27.5v8.5l15-13-6-5.2z" fill="#7cc46a" />
      <path d={ARROW} fill="none" stroke="#262420" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
