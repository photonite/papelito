import { avatar } from "coquena-avatars";
import face from "coquena-avatars/face";

/** A profile's origami animal, `origami:<n>` with n in 0..255 (see the origami_avatars migration), drawn at build time. */
export const ANIMALS = 256;

export function generateStaticParams() {
  return Array.from({ length: ANIMALS }, (_, n) => ({ file: `${n}.svg` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const n = Number((await params).file.match(/^(\d{1,3})\.svg$/)?.[1] ?? NaN);
  if (!(n < ANIMALS)) return new Response(null, { status: 404 });
  return new Response(avatar(n, { variant: face }), {
    headers: {
      "Content-Type": "image/svg+xml",
      // A week, not forever: a new version of the artwork keeps the same addresses.
      "Cache-Control": "public, max-age=604800",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
