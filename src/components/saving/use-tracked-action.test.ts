import { beforeEach, expect, test, vi } from "vitest";
import { OperationOwner } from "@/lib/form-operations/operation-owner";

const mocks = vi.hoisted(() => ({
  owner: undefined as unknown as import("@/lib/form-operations/operation-owner").OperationOwner,
  post: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useRef: <T,>(value: T) => ({ current: value }),
  useState: <T,>(value: T) => [value, vi.fn()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string) => key }));
vi.mock("@/lib/form-operations/client-request", () => ({ postTrackedSave: mocks.post }));
vi.mock("./operation-provider", () => ({ useOperationOwner: () => mocks.owner, useOperations: () => mocks.owner.getSnapshot() }));

import { resetRefreshes } from "./live-refresh";
import { landedDetails, pendingDetails, resetLanded } from "./pending-details";
import { useTrackedAction } from "./use-tracked-action";

const answer = (status: number, body: unknown = {}) => ({ ok: status < 300, status, json: async () => body });

beforeEach(() => {
  resetRefreshes();
  resetLanded();
  mocks.post.mockReset();
  mocks.refresh.mockReset();
  mocks.owner = new OperationOwner(() => ({ accountId: "lena", accessToken: "token", expiresAt: Date.now() + 60_000 }));
  mocks.owner.setAccount("lena");
});

test("runs with one order go one after another, and their items stay drawn once they land", async () => {
  const action = useTrackedAction("todo:a:comment");
  let first!: (value: unknown) => void;
  mocks.post.mockReturnValueOnce(new Promise((resolve) => { first = resolve; })).mockResolvedValueOnce(answer(200));
  const one = action.run({ key: "post", label: "Comment", path: "/api/form-saves/x", snapshot: { text: "one" }, order: "todo:a", rejected: "no" });
  const two = action.run({ key: "post", label: "Comment", path: "/api/form-saves/x", snapshot: { text: "two" }, order: "todo:a", rejected: "no" });
  expect(one).toBeTypeOf("number");
  expect(two).toBeTypeOf("number");
  await vi.waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
  expect(pendingDetails(mocks.owner.getSnapshot(), landedDetails(), 0, "todo:a:comment").map((d) => d.snapshot.text)).toEqual(["one", "two"]);

  first(answer(200));
  await vi.waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(mocks.owner.getSnapshot().every((o) => o.status === "succeeded")).toBe(true));
  expect(pendingDetails(mocks.owner.getSnapshot(), landedDetails(), 0, "todo:a:comment").map((d) => [d.snapshot.text, d.status]))
    .toEqual([["one", "landed"], ["two", "landed"]]);
});

test("a run without an order is refused while one of its key is pending", () => {
  const action = useTrackedAction("todo:a:subtask");
  mocks.post.mockReturnValue(new Promise(() => {}));
  expect(action.run({ key: "delete", label: "Delete", path: "/api/form-saves/x", rejected: "no" })).toBeTypeOf("number");
  expect(action.run({ key: "delete", label: "Delete", path: "/api/form-saves/x", rejected: "no" })).toBe(false);
});

test("an unsure outcome reloads at once and a failed one draws nothing more", async () => {
  const action = useTrackedAction("todo:a:comment");
  mocks.post.mockResolvedValueOnce(answer(500)).mockResolvedValueOnce(answer(400));
  action.run({ key: "post", label: "Comment", path: "/api/form-saves/x", snapshot: { text: "unsure" }, order: "o", rejected: "no" });
  await vi.waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  action.run({ key: "post", label: "Comment", path: "/api/form-saves/x", snapshot: { text: "refused" }, order: "o2", rejected: "no" });
  await vi.waitFor(() => expect(mocks.owner.getSnapshot().some((o) => o.status === "failed")).toBe(true));
  expect(pendingDetails(mocks.owner.getSnapshot(), landedDetails(), 0, "todo:a:comment")).toEqual([]);
  expect(mocks.refresh).toHaveBeenCalledOnce();
});
