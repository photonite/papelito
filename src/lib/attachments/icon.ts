const SAFE_ICON_DATA_URI = /^data:image\/(?:png|x-icon|webp|gif|jpeg);base64,[A-Za-z0-9+/]+=*$/;

export const MAX_ICON_DATA_URI_LENGTH = 45_000;

/** Returns true only for compact, raster-only base64 data URIs safe to render in an <img> tag. */
export function isSafeIconDataUri(value: unknown): value is string {
  return typeof value === "string"
    && value.length <= MAX_ICON_DATA_URI_LENGTH
    && SAFE_ICON_DATA_URI.test(value);
}
