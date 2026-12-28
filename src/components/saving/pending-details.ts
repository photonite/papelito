"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Operation, RecoverySnapshot } from "@/lib/form-operations/operation-owner";
import { nextRefresh, refreshedThrough, useRefreshedThrough } from "./live-refresh";
import { useOperations } from "./operation-provider";

/** A save on a card's details as the card shows it before the server's rows have caught up. */
export type PendingDetail = {
  /** The operation's id: the same while it saves and after it lands, so its row keeps its place. */
  id: number;
  /** What it is about: a delete names its item at the end of its scope. */
  scope: string;
  /** What it saves; empty for a save that carries no draft, such as a delete. */
  snapshot: RecoverySnapshot;
  /** Saving, or landed and waiting for the reload that brings its row. An unsure save is not drawn: the reload after it shows what is true. */
  status: "pending" | "landed";
};

export type Landed = { id: number; scope: string; snapshot: RecoverySnapshot; until: number };

let landed: readonly Landed[] = [];
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const getLanded = () => landed;

/**
 * Keeps a save's item on screen after it succeeds, until a reload that starts after now has finished. Call it from the save
 * itself, before it reports success, so there is no moment when the item is neither saving nor landed.
 */
export function markLanded(id: number, scope: string, snapshot: RecoverySnapshot) {
  const done = refreshedThrough();
  landed = [...landed.filter((entry) => entry.until > done), { id, scope, snapshot, until: nextRefresh() }];
  listeners.forEach((listener) => listener());
}

/** What has landed and is waiting for its reload. */
export const landedDetails = getLanded;

/** For tests. */
export function resetLanded() {
  landed = [];
}

/** The saves of a scope (and the scopes under it) still to be drawn by the card, oldest first. */
export function pendingDetails(operations: readonly Operation[], landedNow: readonly Landed[], through: number, scopePrefix: string): PendingDetail[] {
  const inScope = (scope: string) => scope === scopePrefix || scope.startsWith(`${scopePrefix}:`);
  const running: PendingDetail[] = operations
    .filter((o) => inScope(o.scope) && o.status === "pending")
    .map((o) => ({ id: o.id, scope: o.scope, snapshot: o.snapshot ?? {}, status: "pending" as const }));
  const ids = new Set(running.map((o) => o.id));
  const waiting: PendingDetail[] = landedNow
    .filter((entry) => inScope(entry.scope) && entry.until > through && !ids.has(entry.id))
    .map(({ id, scope, snapshot }) => ({ id, scope, snapshot, status: "landed" }));
  return [...running, ...waiting].sort((a, b) => a.id - b.id);
}

/** `pendingDetails` for the card: saving, or landed but not yet reloaded. */
export function usePendingDetails(scopePrefix: string): PendingDetail[] {
  const operations = useOperations();
  const landedNow = useSyncExternalStore(subscribe, getLanded, getLanded);
  const through = useRefreshedThrough();
  return useMemo(() => pendingDetails(operations, landedNow, through, scopePrefix), [operations, landedNow, through, scopePrefix]);
}
