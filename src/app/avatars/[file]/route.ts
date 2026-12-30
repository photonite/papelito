import { avatar } from "coquena-avatars";
import face from "coquena-avatars/face";
import { ANIMALS as CHOSEN, COLORS, parseChoice } from "@/lib/avatars";

/** A profile's origami animal, `origami:<n>` with n in 0..255 (see the origami_avatars migration), drawn at build time. */
export const ANIMALS = 256;

export function generateStaticParams() {
  return [
    ...Array.from({ length: ANIMALS }, (_, n) => ({ file: `${n}.svg` })),
    // A chosen animal in a chosen color, `origami:<animal>:<color>` (see the choose_avatar migration).
    ...CHOSEN.flatMap((animal) => COLORS.map((color) => ({ file: `${animal}.${color}.svg` }))),
  ];
}

function draw(file: string) {
  const n = Number(file.match(/^(\d{1,3})\.svg$/)?.[1] ?? NaN);
  if (n < ANIMALS) return avatar(n, { variant: face });
  const choice = parseChoice(file.match(/^([a-z-]+)\.([a-z]+)\.svg$/)?.slice(1, 3).join(":"));
  if (!choice || choice === "photo") return null;
  return avatar(0, { variant: { [choice.animal]: face[choice.animal] }, color: choice.color });
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const svg = draw((await params).file);
  if (svg === null) return new Response(null, { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      // A week, not forever: a new version of the artwork keeps the same addresses.
      "Cache-Control": "public, max-age=604800",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
