/** The longest name a person can have; the database cuts anything longer. */
export const NAME_MAX = 60;

/** Whether an account's metadata gives it a name: Google's, or the one asked for at first sign-in. */
export function hasName(meta: unknown) {
  const m = (meta ?? {}) as { full_name?: unknown; name?: unknown };
  return [m.full_name, m.name].some((v) => typeof v === "string" && v.trim() !== "");
}
