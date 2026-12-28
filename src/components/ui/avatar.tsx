"use client";

import { useState } from "react";
import { origamiSvg } from "@/lib/origami";

const PHOTO = /^https:\/\/lh3\.googleusercontent\.com\//;
const ORIGAMI = /^origami:(\d{1,3})$/;

const seedOf = (text: string) => [...text].reduce((sum, c) => (sum * 31 + c.codePointAt(0)!) >>> 0, 0);

/**
 * A person's Google photo, or their origami animal (stored on the profile as `origami:<n>`) if there isn't one or it
 * won't load. Decorative: show the name next to it.
 */
export function Avatar({ name, url, size = 28 }: { name: string; url: string | null; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const isPhoto = !!url && PHOTO.test(url);
  const photo = isPhoto && failed !== url ? url : null;
  const stored = url?.match(ORIGAMI);
  // shortcut: a photo that fails to load gets an animal picked from its address, which can differ from the account's own; pass the stored number too if that shows up.
  // shortcut: callers without a stored picture (notifications matched by name, a note being created) get an animal picked from the name; pass the profile's value if that shows up.
  const seed = stored ? Number(stored[1]) : seedOf(isPhoto ? url : name);
  const style = { width: size, height: size };

  return (
    // eslint-disable-next-line @next/next/no-img-element -- a photo loaded straight from Google, or an animal drawn in the page
    <img
      src={photo ?? `data:image/svg+xml,${encodeURIComponent(origamiSvg(seed))}`}
      alt=""
      referrerPolicy="no-referrer"
      data-testid={photo ? "avatar-photo" : "avatar-origami"}
      className="shrink-0 rounded-full object-cover"
      style={style}
      onError={photo ? () => setFailed(photo) : undefined}
      // An image that failed before hydration never fires onError.
      ref={(img) => {
        if (photo && img?.complete && img.naturalWidth === 0) setFailed(photo);
      }}
    />
  );
}
