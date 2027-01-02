"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { OperationOwner, type Operation } from "@/lib/form-operations/operation-owner";

type Token = { accountId: string; accessToken: string; expiresAt: number };

const Context = createContext<OperationOwner | null>(null);
const noOperations: readonly Operation[] = [];

export function OperationProvider({ children }: { children: React.ReactNode }) {
  const [{ owner, setToken }] = useState(() => {
    let token: Token | null = null;
    return {
      owner: new OperationOwner(() => token),
      setToken: (next: Token | null) => { token = next; },
    };
  });

  useEffect(() => {
    let cancelled = false;
    let unsubscribe = () => {};
    // Loaded here, not imported, so the Supabase client stays out of every page's first load.
    void import("@/lib/supabase/client").then(({ createClient }) => {
      if (cancelled) return;
      try {
        const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
          setToken(session?.user && session.expires_at
            ? { accountId: session.user.id, accessToken: session.access_token, expiresAt: session.expires_at * 1000 }
            : null);
          owner.setAccount(session?.user?.id ?? null);
        });
        unsubscribe = () => subscription.unsubscribe();
      } catch {
        // Supabase env vars are not configured in this preview environment.
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
      setToken(null);
      owner.setAccount(null);
    };
  }, [owner, setToken]);

  return <Context.Provider value={owner}>{children}</Context.Provider>;
}

export function useOperationOwner() {
  const owner = useContext(Context);
  if (!owner) throw new Error("OperationProvider is missing.");
  return owner;
}

export function useOperations() {
  const owner = useOperationOwner();
  return useSyncExternalStore(owner.subscribe, owner.getSnapshot, () => noOperations);
}
