// Three drawn dots, coral, yellow and blue, each with a darker side and the soft shadow the other glyphs have.
const DOTS = [
  { x: 4.4, fill: "#f0837a", shade: "#dc6259" },
  { x: 27.4, fill: "#ffdf80", shade: "#f3bd55" },
  { x: 50.4, fill: "#a5d0f6", shade: "#78aee6" },
];

/** More actions: three paper dots. */
export function MoreGlyph({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 72 72" className={className}>
      {DOTS.map(({ x, fill, shade }) => {
        const dot = `M${x} 36A8.6 8.6 0 1 1 ${x + 17.2} 36A8.6 8.6 0 1 1 ${x} 36Z`;
        return (
          <g key={x}>
            <path d={dot} transform="translate(0 2.2)" opacity="0.06" fill="#2a2540" stroke="#2a2540" strokeWidth="5" strokeLinejoin="round" />
            <path d={dot} transform="translate(0 2.2)" opacity="0.12" fill="#2a2540" stroke="#2a2540" strokeWidth="1.6" strokeLinejoin="round" />
            <path d={dot} fill={fill} />
            <path d={`M${x + 13.3} 28.8A8.6 8.6 0 0 1 ${x + 3.9} 43.2A11.6 11.6 0 0 0 ${x + 13.3} 28.8Z`} fill={shade} />
            <path d={dot} fill="none" stroke="#262420" strokeWidth="3.2" />
          </g>
        );
      })}
    </svg>
  );
}
