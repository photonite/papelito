"use client";

import { useState } from "react";
import { animalOf, photoOf } from "@/lib/avatar";

/**
 * A person's Google photo, or their origami animal (stored on the profile as `origami:<n>`) if there isn't one or it
 * won't load. Decorative: show the name next to it.
 */
export function Avatar({ name, url, size = 28 }: { name: string; url: string | null; size?: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const google = photoOf(url);
  const photo = google && failed !== google ? google : null;
  const seed = animalOf(name, url);
  const style = { width: size, height: size };

  return (
    // eslint-disable-next-line @next/next/no-img-element -- a photo loaded straight from Google, or an animal drawn at build time
    <img
      src={photo ?? `/avatars/${seed}.svg`}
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
