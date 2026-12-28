/**
 * Device promos: offers of what this device can do but isn't doing yet. Kept on the device only; see the
 * device-promos spec. Each dismissal snoozes a promo for 14 days, the third retires it, and using it retires it.
 */
export type Promo = "install" | "push";
export type PromoTrigger = "reminder" | "invite";
export type PromoRecord = { dismissals: number; until: number; retired?: boolean };
type Promos = Partial<Record<Promo, PromoRecord>>;

const KEY = "promos";
/** The install hint's key from before promos: it meant "shown once, never again". */
const OLD_INSTALL = "install-hint";
export const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
export const RETIRE_AFTER = 3;

export function canShow(record: PromoRecord | undefined, now: number) {
  return !record || (!record.retired && now >= record.until);
}

/** "undo" is how a toast reports its action was used. */
export function afterClose(record: PromoRecord | undefined, reason: "timeout" | "dismiss" | "undo", now: number): PromoRecord {
  if (reason === "undo") return retire(record);
  const dismissals = (record?.dismissals ?? 0) + 1;
  return { dismissals, until: now + SNOOZE_MS, ...(dismissals >= RETIRE_AFTER ? { retired: true } : {}) };
}

export function retire(record: PromoRecord | undefined): PromoRecord {
  return { dismissals: record?.dismissals ?? 0, until: record?.until ?? 0, retired: true };
}

/** Null when storage is blocked or unreadable: then no promo is shown, better never than every visit. */
export function readPromos(storage: Storage = localStorage): Promos | null {
  try {
    const promos = JSON.parse(storage.getItem(KEY) ?? "{}") as Promos;
    if (storage.getItem(OLD_INSTALL) != null) {
      // A device that saw the old hint counts it as one dismissal, with no snooze left to run.
      promos.install ??= { dismissals: 1, until: 0 };
      storage.setItem(KEY, JSON.stringify(promos));
      storage.removeItem(OLD_INSTALL);
    }
    return promos;
  } catch {
    return null;
  }
}

export function writePromo(promo: Promo, record: PromoRecord, storage: Storage = localStorage) {
  try {
    const promos = readPromos(storage) ?? {};
    promos[promo] = record;
    storage.setItem(KEY, JSON.stringify(promos));
  } catch {}
}

/** Asks the promo host for the promo that fits this moment, after something was saved. */
export function offerPromo(trigger: PromoTrigger) {
  window.dispatchEvent(new CustomEvent<PromoTrigger>("promo", { detail: trigger }));
}
