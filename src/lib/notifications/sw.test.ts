import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, expect, test, vi } from "vitest";

const source = readFileSync(path.join(__dirname, "../../../public/sw.js"), "utf8");

type Handler = (event: object) => void;
let handlers: Record<string, Handler>;
let showNotification: ReturnType<typeof vi.fn>;
let setAppBadge: ReturnType<typeof vi.fn>;
let clearAppBadge: ReturnType<typeof vi.fn>;
let windows: { url: string; focus: ReturnType<typeof vi.fn>; navigate: ReturnType<typeof vi.fn> }[];
let openWindow: ReturnType<typeof vi.fn>;

beforeEach(() => {
  handlers = {};
  showNotification = vi.fn(async () => {});
  setAppBadge = vi.fn(async () => {});
  clearAppBadge = vi.fn(async () => {});
  windows = [];
  openWindow = vi.fn(async () => {});
  const self = {
    addEventListener: (name: string, fn: Handler) => (handlers[name] = fn),
    registration: { showNotification },
    navigator: { setAppBadge, clearAppBadge },
    location: { origin: "https://papelito.test" },
    clients: { matchAll: async () => windows, openWindow },
  };
  runInNewContext(source, { self, URL, Promise });
});

async function dispatch(name: string, event: object) {
  let done: Promise<unknown> = Promise.resolve();
  handlers[name]({ ...event, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

test("a push is shown with its tag, so a newer one about the same todo replaces it, and the badge is set", async () => {
  await dispatch("push", { data: { json: () => ({ title: "Sam finished “flights”", body: "", url: "/t/1", tag: "1", unread: 3 }) } });
  expect(showNotification).toHaveBeenCalledWith("Sam finished “flights”", expect.objectContaining({ tag: "1", renotify: true, data: { url: "/t/1" } }));
  expect(setAppBadge).toHaveBeenCalledWith(3);
});

test("nothing unread clears the badge", async () => {
  await dispatch("push", { data: { json: () => ({ title: "x", url: "/", tag: "t", unread: 0 }) } });
  expect(clearAppBadge).toHaveBeenCalled();
});

test("a push that isn't ours is ignored", async () => {
  await dispatch("push", { data: { json: () => { throw new Error("not json"); } } });
  expect(showNotification).not.toHaveBeenCalled();
});

const click = () => dispatch("notificationclick", { notification: { close: vi.fn(), data: { url: "/t/1?from=push" } } });

test("a click opens the todo when Papelito isn't open", async () => {
  await click();
  expect(openWindow).toHaveBeenCalledWith("https://papelito.test/t/1?from=push");
});

test("a click shows the todo in a Papelito window already open", async () => {
  const w = { url: "https://papelito.test/", focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
  windows = [w];
  await click();
  expect(w.focus).toHaveBeenCalled();
  expect(w.navigate).toHaveBeenCalledWith("https://papelito.test/t/1?from=push");
  expect(openWindow).not.toHaveBeenCalled();
});
