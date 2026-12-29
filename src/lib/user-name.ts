/** The longest name a person can have; the database cuts anything longer. */
export const NAME_MAX = 60;

/** Whether an account's metadata gives it a name: one the person typed, or Google's. */
export function hasName(meta: unknown) {
  const m = (meta ?? {}) as { papelito_name?: unknown; full_name?: unknown; name?: unknown };
  return [m.papelito_name, m.full_name, m.name].some((v) => typeof v === "string" && v.trim() !== "");
}
