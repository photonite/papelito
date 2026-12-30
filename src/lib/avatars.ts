/**
 * The origami animals a person can choose from, and how a profile's stored avatar maps to one. Safe for the browser:
 * it names the animals without their artwork, which the `/avatars` route draws.
 */

/** Every animal in coquena-avatars' face style, by its name there (checked against the library in avatars.test.ts). */
export const ANIMALS = [
  "aguara-guazu", "aguara-pope", "aguila-harpia", "alpaca", "bailarin-azul", "ballena-franca", "boa-curiyu", "carancho",
  "caraya", "cardenal", "carpincho", "carpintero-gigante", "chaja", "chimango", "chinchilla", "chinchillon", "choique",
  "ciervo-de-los-pantanos", "coati", "coipo", "comadreja", "condor", "corzuela", "delfin-franciscana", "dorado",
  "elefante-marino", "escuerzo", "espatula-rosada", "falsa-coral", "federal", "flamenco", "foca-de-weddell", "gato-andino",
  "gato-montes", "gaviota-cocinera", "guanaco", "hornero", "huemul", "huron-menor", "lagarto-overo", "lechuza", "llama",
  "lobito-de-rio", "lobo-marino", "loro-barranquero", "maca-tobiano", "mara", "martin-pescador-grande", "mulita", "nacurutu",
  "nandu", "nutria-gigante", "orca", "oso-de-anteojos", "oso-hormiguero", "oso-melero", "ostrero-austral", "pacu", "pecari",
  "pecho-colorado", "peludo", "picaflor", "pichiciego", "pinguino", "pudu", "puma", "quirquincho", "rana-mono-chaquena",
  "surubi", "surucua-comun", "tapir", "taruca", "tatu-carreta", "tero", "tonina-overa", "tortuga", "tucan",
  "venado-de-las-pampas", "vicuna", "vizcacha", "yacare", "yaguarete", "yaguarundi", "yarara-grande", "zorrino", "zorro-gris",
] as const;

/** The 8 paper colors, in the library's order (its seed picks among these), then the animal's natural colors. */
export const COLORS = ["red", "green", "purple", "orange", "cyan", "gray", "yellow", "blue", "original"] as const;

export type Animal = (typeof ANIMALS)[number];
export type Color = (typeof COLORS)[number];
export type Origami = { animal: Animal; color: Color };
/** What a person chose: an animal in a color, or their Google photo. */
export type Choice = Origami | "photo";

const isAnimal = (value: string): value is Animal => (ANIMALS as readonly string[]).includes(value);
const isColor = (value: string): value is Color => (COLORS as readonly string[]).includes(value);

/** A choice as it is kept in the account's metadata (`papelito_avatar`). */
export const choiceValue = (choice: Choice) => (choice === "photo" ? "photo" : `${choice.animal}:${choice.color}`);

/** A choice read back from untrusted input, or null when it isn't one the app can draw. */
export function parseChoice(value: unknown): Choice | null {
  if (value === "photo") return "photo";
  if (typeof value !== "string") return null;
  const [animal, color, ...rest] = value.split(":");
  return !rest.length && isAnimal(animal) && color !== undefined && isColor(color) ? { animal, color } : null;
}

// A copy of coquena-avatars' hash() and pick(), which it doesn't export; it changes them only in a major version.
function hash(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** The animal and color the library draws for a numbered avatar (`origami:<n>`), so the picker can start from it. */
export function seededOrigami(seed: number): Origami {
  let best: Animal = ANIMALS[0];
  let top = -1;
  for (const animal of ANIMALS) {
    const score = hash(`${seed}/${animal}`);
    if (score > top || (score === top && animal < best)) [best, top] = [animal, score];
  }
  return { animal: best, color: COLORS[hash(String(seed)) % 8] };
}

const NUMBERED = /^origami:(\d{1,3})$/;
const CHOSEN = /^origami:([a-z-]+):([a-z]+)$/;

/** A stored avatar's chosen animal, or null when it is a photo, a numbered animal or anything else. */
export function chosenOrigami(url: string | null): Origami | null {
  const match = url?.match(CHOSEN);
  return match && isAnimal(match[1]) && isColor(match[2]) ? { animal: match[1], color: match[2] } : null;
}

/** What the picker starts from: the person's choice, or what they are shown as today. */
export function currentChoice(url: string | null, hasPhoto: boolean): Choice {
  const chosen = chosenOrigami(url);
  if (chosen) return chosen;
  const numbered = url?.match(NUMBERED);
  if (numbered) return seededOrigami(Number(numbered[1]) % 256);
  return hasPhoto ? "photo" : seededOrigami(0);
}

/** Where an animal's picture is served. */
export const origamiPath = ({ animal, color }: Origami) => `/avatars/${animal}.${color}.svg`;

/** The account's Google photo, from its metadata, when there is one the app may load. */
export function googlePhoto(meta: unknown): string | null {
  const m = (meta ?? {}) as { avatar_url?: unknown; picture?: unknown };
  const url = m.avatar_url ?? m.picture;
  return typeof url === "string" && /^https:\/\/lh3\.googleusercontent\.com\//.test(url) ? url : null;
}

/** The animal an account is given before it chooses, as the database picks it: `origami:<the id's last byte>`. */
export const ownOrigami = (id: string) => seededOrigami(parseInt(id.slice(-2), 16) || 0);
