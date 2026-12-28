import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  type Callback = () => void;
  type Effect = () => void | (() => void);
  class Channel {
    subscribed = false;
    callbacks = new Map<string, Callback>();
    on(_event: string, filter: { table: string }, callback: Callback) {
      if (this.subscribed) throw new Error("Cannot add callbacks after subscribing");
      this.callbacks.set(filter.table, callback);
      return this;
    }
    subscribe(callback: (status: string) => void) {
      this.subscribed = true;
      callback("SUBSCRIBED");
      return this;
    }
  }
  const channels = new Map<string, Channel>();
  const client = {
    channel(name: string) {
      if (!channels.has(name)) channels.set(name, new Channel());
      return channels.get(name)!;
    },
    realtime: { setAuth: vi.fn(async () => {}) },
    removeChannel: vi.fn(() => new Promise(() => {})),
  };
  return { channels, client, effects: [] as Effect[], refresh: vi.fn() };
});

vi.mock("react", () => ({ useEffect: (effect: () => void | (() => void)) => mocks.effects.push(effect) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => mocks.client }));

import { LiveRefresh, nextRefresh, refreshedThrough, refreshSoon, resetRefreshes, setRefreshRunner } from "./live-refresh";

describe("live refresh subscriptions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.channels.clear();
    mocks.effects.length = 0;
    mocks.refresh.mockClear();
    vi.stubGlobal("document", { addEventListener: vi.fn(), removeEventListener: vi.fn(), visibilityState: "visible" });
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test("concurrent mounts and remounts do not reuse subscribed or closing channels", async () => {
    LiveRefresh();
    const cleanupFirst = mocks.effects[0]();
    await vi.dynamicImportSettled();

    LiveRefresh();
    const cleanupSecond = mocks.effects[1]();
    await vi.dynamicImportSettled();
    expect(mocks.channels.size).toBe(2);

    if (typeof cleanupFirst === "function") cleanupFirst();
    LiveRefresh();
    const cleanupThird = mocks.effects[2]();
    await vi.dynamicImportSettled();
    expect(mocks.channels.size).toBe(3);

    vi.clearAllTimers();
    const active = [...mocks.channels.values()].at(-1)!;
    active.callbacks.get("board_access_events")?.();
    vi.advanceTimersByTime(150);
    expect(mocks.refresh).toHaveBeenCalledOnce();
    if (typeof cleanupSecond === "function") cleanupSecond();
    if (typeof cleanupThird === "function") cleanupThird();
  });

  test("unmounting before the client has loaded opens no channel", async () => {
    LiveRefresh();
    const cleanup = mocks.effects[0]();
    if (typeof cleanup === "function") cleanup();
    await vi.dynamicImportSettled();
    expect(mocks.channels.size).toBe(0);
  });
});

describe("shared reloads", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRefreshes();
  });
  afterEach(() => {
    resetRefreshes();
    vi.useRealTimers();
  });

  test("asks close together make one reload", () => {
    const router = { refresh: vi.fn() };
    refreshSoon(router);
    vi.advanceTimersByTime(100);
    refreshSoon(router);
    vi.advanceTimersByTime(100);
    refreshSoon(router);
    expect(router.refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(150);
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  test("a steady stream of asks still reloads by the maximum wait", () => {
    const router = { refresh: vi.fn() };
    for (let t = 0; t < 1000; t += 100) {
      refreshSoon(router);
      vi.advanceTimersByTime(100);
    }
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  test("an ask during a reload makes exactly one more, and the count moves only when a reload finishes", () => {
    const router = { refresh: vi.fn() };
    const finishes: (() => void)[] = [];
    setRefreshRunner((done) => { router.refresh(); finishes.push(done); });

    refreshSoon(router);
    vi.advanceTimersByTime(150);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    // Something lands while the first reload runs: only a reload that starts after it shows it.
    const needed = nextRefresh();
    expect(needed).toBe(2);
    refreshSoon(router);
    refreshSoon(router);
    vi.advanceTimersByTime(1000);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(refreshedThrough()).toBe(0);

    finishes[0]();
    expect(refreshedThrough()).toBe(1);
    vi.advanceTimersByTime(150);
    expect(router.refresh).toHaveBeenCalledTimes(2);
    expect(refreshedThrough()).toBeLessThan(needed);
    finishes[1]();
    expect(refreshedThrough()).toBe(needed);
    vi.advanceTimersByTime(1000);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});
