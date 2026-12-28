"use client";

import { postTrackedSave } from "@/lib/form-operations/client-request";

/**
 * Push on this device, in the browser: whether it can work here, and turning it on and off. A device is its
 * subscription's endpoint, kept on the server by /api/form-saves/account/push.
 */
export type PushSupport = "ok" | "ios-install" | "unsupported";

type PushWindow = Window & { navigator: Navigator & { standalone?: boolean } };

export function pushSupport(win: PushWindow = window as PushWindow): PushSupport {
  const ios = /iP(hone|ad|od)/.test(win.navigator.userAgent) || (win.navigator.platform === "MacIntel" && win.navigator.maxTouchPoints > 1);
  const installed = win.matchMedia("(display-mode: standalone)").matches || !!win.navigator.standalone;
  // Safari on iPhone and iPad offers push only to apps on the home screen.
  if (ios && !installed) return "ios-install";
  return "serviceWorker" in win.navigator && "PushManager" in win && "Notification" in win ? "ok" : "unsupported";
}

const registration = () => navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);

/** This device's subscription, if push is on here. Never asks for permission. */
export async function currentSubscription() {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function keyBytes(base64url: string) {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "="));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Asks the browser for permission (call it from a tap) and subscribes. "denied" when the person or the
 * browser refused; the subscription otherwise, for the caller to save.
 */
export async function subscribe(): Promise<PushSubscription | "denied"> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key) throw new Error("Push isn't configured.");
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const reg = await registration();
  return (await reg.pushManager.getSubscription()) ?? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
}

/** Posts a form save as the signed-in person. False when signed out or when it did not save. */
export async function saveSigned(path: string, locale: string, form: FormData) {
  const { createClient } = await import("@/lib/supabase/client");
  const access = (await createClient().auth.getSession()).data.session?.access_token;
  if (!access) return false;
  try {
    return (await postTrackedSave(path, access, locale, form)).ok;
  } catch {
    return false;
  }
}

/** Turns push on for this device: asks the browser (call it from a tap), then saves the device. */
export async function turnOnPush(locale: string): Promise<PushSubscription | "blocked" | "failed"> {
  try {
    const sub = await subscribe();
    if (sub === "denied") return "blocked";
    return (await saveSigned("/api/form-saves/account/push", locale, deviceForm(sub))) ? sub : "failed";
  } catch {
    return "failed";
  }
}

/** The form a subscription is saved with. */
export function deviceForm(sub: PushSubscription, withKeys = true) {
  const form = new FormData();
  form.set("endpoint", sub.endpoint);
  if (withKeys) {
    const json = sub.toJSON();
    form.set("p256dh", json.keys?.p256dh ?? "");
    form.set("auth", json.keys?.auth ?? "");
  }
  return form;
}

/** Shows the unread count on the installed app's icon, where the device supports it. */
export function showUnreadOnIcon(count: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (!nav.setAppBadge) return;
  void (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.())?.catch(() => {});
}

/**
 * Lets go of this browser's subscription when it isn't the signed-in person's: someone else turned push on here
 * and never signed out (a session that ran out, a shared device). The push service then refuses it, and the
 * server forgets it. `isMine` answers from the person's own devices.
 */
export async function releaseForeignSubscription(isMine: (endpoint: string) => Promise<boolean | null>) {
  const sub = await currentSubscription();
  if (!sub) return false;
  // null: the check itself failed, so keep it rather than guess.
  if ((await isMine(sub.endpoint)) !== false) return false;
  await sub.unsubscribe();
  return true;
}
