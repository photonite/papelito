"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { secondary } from "@/components/ui/buttons";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { BackGlyph } from "@/components/ui/glyphs";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import { currentSubscription, deviceForm, pushSupport, subscribe, type PushSupport } from "@/lib/push-client";

export type Channels = { category: Category; push: boolean; email: boolean }[];
type Category = "for_you" | "comments" | "progress" | "people" | "invitations" | "reminders";

async function token() {
  const { createClient } = await import("@/lib/supabase/client");
  return (await createClient().auth.getSession()).data.session?.access_token ?? null;
}

async function save(path: string, locale: string, form: FormData) {
  const access = await token();
  if (!access) return false;
  try {
    return (await postTrackedSave(path, access, locale, form)).ok;
  } catch {
    return false;
  }
}

const noChange = () => () => {};

/** Push on this device: turning it on asks the browser, and only from this button. */
export function PushToggle({ devices, onChange }: { devices: string[]; onChange: (devices: string[]) => void }) {
  const t = useTranslations("notificationSettings");
  const c = useTranslations("common");
  const locale = useLocale();
  // Null on the server and the first paint, before the browser has been asked.
  const support = useSyncExternalStore<PushSupport | null>(noChange, () => pushSupport(), () => null);
  const [mine, setMine] = useState<PushSubscription | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "blocked" | "failed">("idle");
  useEffect(() => {
    void currentSubscription().then(setMine).catch(() => {});
  }, []);
  if (!support) return null;
  const blocked = state === "blocked" || (support === "ok" && Notification.permission === "denied");
  if (support !== "ok") {
    return (
      <p data-testid="push-unavailable" className="px-2 text-xs">
        {support === "ios-install" ? <>{t("iosInstall")} <Link href="/install" className="underline">{t("installLink")}</Link></> : t("unsupported")}
      </p>
    );
  }
  const on = !!mine && devices.includes(mine.endpoint);

  async function turnOn() {
    setState("busy");
    try {
      const sub = await subscribe();
      if (sub === "denied") return setState("blocked");
      if (!(await save("/api/form-saves/account/push", locale, deviceForm(sub)))) return setState("failed");
      setMine(sub);
      onChange([...devices.filter((d) => d !== sub.endpoint), sub.endpoint]);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  async function turnOff() {
    if (!mine) return;
    setState("busy");
    if (!(await save("/api/form-saves/account/push", locale, deviceForm(mine, false)))) return setState("failed");
    await mine.unsubscribe().catch(() => {});
    onChange(devices.filter((d) => d !== mine.endpoint));
    setMine(null);
    setState("idle");
  }

  return (
    <div data-testid="push-device" className="flex flex-col gap-1 px-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <span className="flex items-center gap-2"><Icon e="📲" className="size-6" />{on ? t("deviceOn") : t("device")}</span>
        {!blocked && (
          <button type="button" data-testid="push-device-toggle" disabled={state === "busy"} className={secondary} onClick={on ? turnOff : turnOn}>
            {on ? t("turnOff") : t("turnOn")}
          </button>
        )}
      </div>
      {blocked && <p role="status" className="text-xs">{t("blocked")}</p>}
      {state === "failed" && <p role="alert" className="text-xs text-danger">{c("tryAgain")}</p>}
    </div>
  );
}

/** What reaches a person by push and by email, per category, and push on this device. In-app always shows. */
export function NotificationSettings({ onBack }: { onBack: () => void }) {
  const t = useTranslations("notificationSettings");
  const c = useTranslations("common");
  const locale = useLocale();
  const [channels, setChannels] = useState<Channels | null>(null);
  const [devices, setDevices] = useState<string[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void import("@/lib/supabase/client").then(async ({ createClient }) => {
      const supabase = createClient();
      const [mine, subs] = await Promise.all([supabase.rpc("my_notification_channels"), supabase.from("push_subscriptions").select("endpoint")]);
      if (cancelled) return;
      if (mine.error) return setError(true);
      setChannels(mine.data as Channels);
      setDevices((subs.data ?? []).map((s) => s.endpoint));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function change(category: Category, channel: "push" | "email", on: boolean) {
    const set = (value: boolean) => setChannels((all) => all?.map((r) => (r.category === category ? { ...r, [channel]: value } : r)) ?? null);
    set(on);
    setError(false);
    const form = new FormData();
    form.set("category", category);
    form.set("channel", channel);
    form.set("on", on ? "1" : "0");
    if (!(await save("/api/form-saves/account/notifications", locale, form))) {
      set(!on);
      setError(true);
    }
  }

  const head = (e: "📲" | "✉️", label: string) => (
    <th scope="col" className="w-12 font-normal"><span aria-label={label} data-tooltip={label} className="inline-flex"><Icon e={e} className="size-6" /></span></th>
  );
  return (
    <div data-testid="notification-settings" className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <button type="button" data-testid="notification-settings-back" aria-label={t("back")} data-tooltip={t("back")} onClick={onBack} className="flex size-11 items-center justify-center rounded-lg hover:bg-foreground/[0.07]">
          <BackGlyph className="size-5 rtl:-scale-x-100" />
        </button>
        <h3 className="font-hand text-xl">{t("title")}</h3>
      </div>
      {error && <p role="alert" className="px-2 text-danger">{c("tryAgain")}</p>}
      {channels && (
        <table className="w-full text-start">
          <thead><tr><th scope="col" className="sr-only">{t("title")}</th>{head("📲", t("push"))}{head("✉️", t("email"))}</tr></thead>
          <tbody>
            {channels.map((r) => (
              <tr key={r.category} data-testid={`channel-${r.category}`}>
                <th scope="row" className="px-2 py-1.5 text-start font-normal">
                  <span className="block font-medium">{t(r.category)}</span>
                  <span className="block text-xs note-muted">{t(`${r.category}Hint`)}</span>
                </th>
                <td className="text-center">
                  <Checkbox checked={r.push} aria-label={t("toggle", { channel: t("push"), category: t(r.category) })} onChange={(e) => change(r.category, "push", e.target.checked)} />
                </td>
                <td className="text-center">
                  {r.category === "invitations" ? (
                    <span data-testid="email-fixed" aria-label={t("emailFixed")} data-tooltip={t("emailFixed")} className="note-muted">—</span>
                  ) : (
                    <Checkbox checked={r.email} aria-label={t("toggle", { channel: t("email"), category: t(r.category) })} onChange={(e) => change(r.category, "email", e.target.checked)} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="px-2 text-xs note-muted">{t("inAppAlways")}</p>
      <div className="my-1 border-t border-dashed border-current/20" />
      <PushToggle devices={devices} onChange={setDevices} />
      {channels?.some((r) => r.push) && devices.length === 0 && (
        <p data-testid="no-push-device" className="px-2 text-xs">{t("noDevice")}</p>
      )}
    </div>
  );
}
