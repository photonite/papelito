import { beforeEach, expect, test, vi } from "vitest";
import type { Operation } from "@/lib/form-operations/operation-owner";
import { refreshSoon, resetRefreshes, setRefreshRunner } from "./live-refresh";
import { landedDetails, markLanded, pendingDetails, resetLanded } from "./pending-details";

const op = (id: number, status: Operation["status"], scope = "todo:a:composer"): Operation =>
  ({ id, scope, label: "Comment", status, ...(status === "succeeded" ? {} : { snapshot: { text: `c${id}` } }) });

beforeEach(() => {
  vi.useFakeTimers();
  resetRefreshes();
  resetLanded();
});

test("a save is listed while pending, kept after it lands until a later reload finishes, then dropped", () => {
  const finishes: (() => void)[] = [];
  setRefreshRunner((done) => { finishes.push(done); });
  expect(pendingDetails([op(1, "pending")], landedDetails(), 0, "todo:a:composer")).toEqual([
    { id: 1, scope: "todo:a:composer", snapshot: { text: "c1" }, status: "pending" },
  ]);

  // The save lands: marked from inside the save, and then the owner drops its snapshot.
  markLanded(1, "todo:a:composer", { text: "c1" });
  refreshSoon({ refresh: () => {} });
  expect(pendingDetails([op(1, "succeeded")], landedDetails(), 0, "todo:a:composer").map((d) => d.status)).toEqual(["landed"]);

  vi.advanceTimersByTime(150);
  expect(finishes).toHaveLength(1);
  expect(pendingDetails([], landedDetails(), 0, "todo:a:composer")).toHaveLength(1);
  finishes[0]();
  expect(pendingDetails([], landedDetails(), 1, "todo:a:composer")).toEqual([]);
});

test("a save that lands during a reload waits for the next one", () => {
  const finishes: (() => void)[] = [];
  setRefreshRunner((done) => { finishes.push(done); });
  refreshSoon({ refresh: () => {} });
  vi.advanceTimersByTime(150);
  markLanded(2, "todo:a:composer", { text: "c2" });
  finishes[0]();
  expect(pendingDetails([], landedDetails(), 1, "todo:a:composer")).toHaveLength(1);
  expect(pendingDetails([], landedDetails(), 2, "todo:a:composer")).toEqual([]);
});

test("failed and unsure saves are not listed, and other scopes are left out", () => {
  const listed = pendingDetails(
    [op(1, "failed"), op(2, "unknown"), op(3, "pending", "todo:b:composer"), op(4, "pending", "todo:a:composer:7")],
    [], 0, "todo:a:composer",
  );
  expect(listed.map((d) => [d.id, d.status])).toEqual([[4, "pending"]]);
});

test("a save both pending and landed is listed once, in order", () => {
  markLanded(5, "todo:a:composer", { text: "c5" });
  const listed = pendingDetails([op(6, "pending"), op(5, "pending")], landedDetails(), 0, "todo:a:composer");
  expect(listed.map((d) => d.id)).toEqual([5, 6]);
});
