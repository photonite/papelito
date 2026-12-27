import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { deviceForm, pushSupport, releaseForeignSubscription, showUnreadOnIcon, subscribe } from "./push-client";

const win = (ua: string, { standalone = false, push = true, touch = 0, platform = "Linux" } = {}) =>
  ({
    navigator: { userAgent: ua, platform, maxTouchPoints: touch, standalone, ...(push ? { serviceWorker: {} } : {}) },
    matchMedia: () => ({ matches: standalone }),
    ...(push ? { PushManager: class {}, Notification: class {} } : {}),
  }) as unknown as Window;

test("an iPhone or iPad browser needs Papelito on the home screen first", () => {
  expect(pushSupport(win("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"))).toBe("ios-install");
  expect(pushSupport(win("Mozilla/5.0 (Macintosh)", { platform: "MacIntel", touch: 5 }))).toBe("ios-install");
  expect(pushSupport(win("Mozilla/5.0 (iPhone)", { standalone: true }))).toBe("ok");
});

test("a browser without push says so", () => {
  expect(pushSupport(win("Mozilla/5.0 (X11; Linux)", { push: false }))).toBe("unsupported");
  expect(pushSupport(win("Mozilla/5.0 (Linux; Android 15)"))).toBe("ok");
});

const pushManager = { getSubscription: vi.fn(), subscribe: vi.fn() };
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "BAEC");
  vi.stubGlobal("Notification", { requestPermission: vi.fn() });
  vi.stubGlobal("navigator", { serviceWorker: { register: vi.fn(async () => {}), ready: Promise.resolve({ pushManager }) } });
  pushManager.getSubscription.mockResolvedValue(null);
  pushManager.subscribe.mockResolvedValue({ endpoint: "https://fcm.googleapis.com/fcm/send/a" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

test("refusing the browser's prompt subscribes nothing", async () => {
  vi.mocked(Notification.requestPermission).mockResolvedValue("denied");
  expect(await subscribe()).toBe("denied");
  expect(pushManager.subscribe).not.toHaveBeenCalled();
});

test("allowing it subscribes with the app's key, for visible pushes only", async () => {
  vi.mocked(Notification.requestPermission).mockResolvedValue("granted");
  expect(await subscribe()).toEqual({ endpoint: "https://fcm.googleapis.com/fcm/send/a" });
  expect(navigator.serviceWorker.register).toHaveBeenCalledWith("/sw.js");
  expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: Uint8Array.from([4, 1, 2]) });
});

test("a device is saved with its keys, and turned off by its endpoint alone", () => {
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/a", toJSON: () => ({ keys: { p256dh: "k", auth: "a" } }) } as unknown as PushSubscription;
  expect(Object.fromEntries(deviceForm(sub))).toEqual({ endpoint: "https://fcm.googleapis.com/fcm/send/a", p256dh: "k", auth: "a" });
  expect(Object.fromEntries(deviceForm(sub, false))).toEqual({ endpoint: "https://fcm.googleapis.com/fcm/send/a" });
});

test("the unread count goes on the app icon, and nothing unread clears it", () => {
  const setAppBadge = vi.fn(async () => {});
  const clearAppBadge = vi.fn(async () => {});
  vi.stubGlobal("navigator", { setAppBadge, clearAppBadge });
  showUnreadOnIcon(3);
  expect(setAppBadge).toHaveBeenCalledWith(3);
  showUnreadOnIcon(0);
  expect(clearAppBadge).toHaveBeenCalled();
});

describe("a subscription someone else left on this browser", () => {
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/a", unsubscribe: vi.fn(async () => true) };
  beforeEach(() => {
    const nav = { userAgent: "Linux", platform: "Linux", maxTouchPoints: 0, serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) } };
    vi.stubGlobal("navigator", nav);
    vi.stubGlobal("window", { navigator: nav, matchMedia: () => ({ matches: false }), PushManager: class {}, Notification: class {} });
  });

  test("is let go of when it isn't the signed-in person's", async () => {
    expect(await releaseForeignSubscription(async () => false)).toBe(true);
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  test("is kept when it is theirs, or when that can't be checked", async () => {
    expect(await releaseForeignSubscription(async () => true)).toBe(false);
    expect(await releaseForeignSubscription(async () => null)).toBe(false);
    expect(sub.unsubscribe).not.toHaveBeenCalled();
  });
});
