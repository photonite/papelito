const PHOTO = /^https:\/\/lh3\.googleusercontent\.com\//;
const ORIGAMI = /^origami:(\d{1,3})$/;

const seedOf = (text: string) => [...text].reduce((sum, c) => (sum * 31 + c.codePointAt(0)!) >>> 0, 0);

/** A stored picture that is a Google photo, the only kind ever loaded from a server. */
export const photoOf = (url: string | null | undefined) => (url && PHOTO.test(url) ? url : null);

/** Which of the 256 origami animals stands for a person: the stored one, or one picked from the photo address or the name. */
export function animalOf(name: string, url: string | null | undefined) {
  const stored = url?.match(ORIGAMI);
  // shortcut: a photo that fails to load gets an animal picked from its address, which can differ from the account's own; pass the stored number too if that shows up.
  // shortcut: callers without a stored picture (notifications matched by name, a note being created, a deleted account) get an animal picked from the name; pass the profile's value if that shows up.
  return stored ? Number(stored[1]) % 256 : seedOf(photoOf(url) ?? name) % 256;
}
