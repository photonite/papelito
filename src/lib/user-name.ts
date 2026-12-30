/** The longest name a person can have; the database cuts anything longer. */
export const NAME_MAX = 60;

/** Whether the person has saved a name in the app. Google's name doesn't count: the welcome screen offers it to keep. */
export function hasName(meta: unknown) {
  const name = (meta as { papelito_name?: unknown } | null | undefined)?.papelito_name;
  return typeof name === "string" && name.trim() !== "";
}

/** The name Google gave the account, to fill in on the welcome screen, or "". */
export function googleName(meta: unknown) {
  const m = (meta ?? {}) as { full_name?: unknown; name?: unknown };
  const name = [m.full_name, m.name].find((v) => typeof v === "string" && v.trim());
  return typeof name === "string" ? name.trim().slice(0, NAME_MAX) : "";
}
