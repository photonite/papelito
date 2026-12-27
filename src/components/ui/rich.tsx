import { inkPieces } from "@/lib/emoji";
import { mentionPieces } from "@/lib/mentions";
import { openMojiUrl } from "@/lib/openmoji";
import { MentionChip } from "@/components/ui/mention";

function Ink({ text }: { text: string }) {
  return inkPieces(text).map((piece, i) =>
    piece.code ? (
      <span key={i} data-testid="ink" className="ink" style={{ "--ink": `url(${openMojiUrl(piece.code)})` } as React.CSSProperties}>
        {/* Invisible, but still what gets copied and read out. */}
        <span className="opacity-0">{piece.text}</span>
      </span>
    ) : (
      piece.text
    ),
  );
}

/** Text as people wrote it, with OpenMoji drawings where available and mentions as chips. */
export function Rich({ text }: { text: string }) {
  return mentionPieces(text).map((piece, i) =>
    piece.type === "text" ? <Ink key={i} text={piece.text} /> : <MentionChip key={i} mention={piece.mention} />,
  );
}
