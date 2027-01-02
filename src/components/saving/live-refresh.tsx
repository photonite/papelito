"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";

export const REFRESH_WAIT = 150;
export const REFRESH_MAX_WAIT = 1000;

type Runner = (done: () => void) => void;

let timer: ReturnType<typeof setTimeout> | undefined;
let firstAskedAt: number | undefined;
let running = false;
let queued = false;
let fallback: { refresh: () => void } | undefined;
let runner: Runner | undefined;
let started = 0;
let finished = 0;
const listeners = new Set<() => void>();

function fire() {
  timer = undefined;
  firstAskedAt = undefined;
  running = true;
  const run = ++started;
  const done = () => {
    running = false;
    finished = run;
    listeners.forEach((listener) => listener());
    if (queued) {
      queued = false;
      ask();
    }
  };
  if (runner) runner(done);
  else {
    fallback?.refresh();
    done();
  }
}

function ask() {
  // One reload at a time: what is asked for during one is caught by a single reload after it.
  if (running) { queued = true; return; }
  const now = Date.now();
  firstAskedAt ??= now;
  clearTimeout(timer);
  timer = setTimeout(fire, Math.max(0, Math.min(REFRESH_WAIT, firstAskedAt + REFRESH_MAX_WAIT - now)));
}

/**
 * Asks for one refresh from the server. Asks close together (saves landing in a row, the list and the bell catching up, Realtime
 * echoing our own save) share it; a steady stream still refreshes within REFRESH_MAX_WAIT.
 */
export function refreshSoon(router: { refresh: () => void }) {
  fallback = router;
  ask();
}

/** Who runs the shared reloads; without one, a reload is the last asker's `refresh()` and counts as finished at once. */
export function setRefreshRunner(next: Runner | undefined) {
  runner = next;
}

/** The number a reload must reach to have started after now: what landed before it is then on screen. */
export function nextRefresh() {
  return started + 1;
}

/** The last reload that has finished. Something that landed is on screen once this reaches the `nextRefresh()` taken then. */
export function refreshedThrough() {
  return finished;
}

/** `refreshedThrough()`, re-rendering as reloads finish. */
export function useRefreshedThrough() {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refreshedThrough,
    () => 0,
  );
}

/** Runs the shared reloads in a transition, so the app knows when each has finished. */
export function RefreshRunner() {
  const router = useRouter();
  const [isPending, start] = useTransition();
  const [running, setRunning] = useState(0);
  const waiting = useRef<(() => void) | null>(null);
  const release = () => {
    const done = waiting.current;
    waiting.current = null;
    done?.();
  };
  useEffect(() => {
    setRefreshRunner((done) => {
      waiting.current = done;
      setRunning((n) => n + 1);
      start(() => router.refresh());
    });
    // Leaving mid-reload must not hold every later reload back.
    return () => { setRefreshRunner(undefined); release(); };
  }, [router]);
  // Before paint: what the card drew for a save gives way to the server's row in the same frame, never both at once.
  useLayoutEffect(() => {
    if (running && !isPending) release();
  }, [running, isPending]);
  return null;
}

/** For tests: forget every reload asked for or run. */
export function resetRefreshes() {
  clearTimeout(timer);
  timer = firstAskedAt = fallback = runner = undefined;
  running = queued = false;
  started = finished = 0;
  listeners.clear();
}

const caught = new Set<string>();

/**
 * What a source (the list, the bell) may have missed between the server render and its subscription, asked for once per page load.
 * Opening another board remounts the sources, but the board was just fetched, so there is nothing to catch up on and no late
 * re-render to show as a flicker after the board changes.
 */
export function catchUp(source: string, router: { refresh: () => void }) {
  if (caught.has(source)) return;
  caught.add(source);
  refreshSoon(router);
}

/** Re-renders the list from the server when a todo or share the user can see changes. */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    let remove = () => {};
    const refresh = () => refreshSoon(router);

    // Loaded here, not imported, so the Supabase client stays out of the page's first load.
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (cancelled) return;
      let supabase: ReturnType<typeof createClient>;
      try {
        supabase = createClient();
      } catch {
        return;
      }
      const channel = supabase
        .channel(`todo-list-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "todos" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "todo_members" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "todo_invites" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "board_access_events" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "todo_activity" }, refresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "todo_entries" }, refresh);
      remove = () => void supabase.removeChannel(channel);
      // Realtime applies RLS with the user's token, so set it before subscribing.
      void supabase.realtime.setAuth().then(() => {
        if (cancelled) return;
        channel.subscribe((status) => {
          // Catch anything that changed between the server render and the subscription.
          if (status === "SUBSCRIBED") catchUp("list", router);
        });
      });
    });
    // Coming back to the tab, not the window being focused: clicking into the page from the developer tools is not coming back.
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", visible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", visible);
      remove();
    };
  }, [router]);

  return null;
}
