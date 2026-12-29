"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { RETURN_COOKIE } from "@/lib/sharing/return-path";

function rememberReturnPath(path: string) {
  document.cookie = `${RETURN_COOKIE}=${path}; Max-Age=600; Path=/; SameSite=Lax`;
}

/** Google's "G" mark, in its own colors. */
function GoogleG({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className}>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function GoogleButton({ returnTo }: { returnTo?: string }) {
  const t = useTranslations("login");
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setFailed(false);
    if (returnTo) rememberReturnPath(returnTo);
    // Loaded on click, not imported, so the Supabase client stays out of the login page's first load.
    const { createClient } = await import("@/lib/supabase/client");
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) setFailed(true);
  }

  return (
    <>
      <button
        onClick={signIn}
        className="flex w-full items-center justify-center gap-3 rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90"
      >
        {/* Google's G sits on white, as Google asks for on a dark button. */}
        <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded bg-white">
          <GoogleG className="size-4" />
        </span>
        {t("continue")}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-red-600">
          {t("googleFailed")}
        </p>
      )}
    </>
  );
}
