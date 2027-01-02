import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isTodoPath, safeReturnPath } from "@/lib/sharing/return-path";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { hasName } from "@/lib/user-name";

// What someone without a name yet can still open: the name step itself, sign-in, the privacy policy and the app manifest.
const NAMELESS_OK = /^\/(welcome|privacy|auth\/|api\/|manifest\.webmanifest)/;

// Refreshes the session cookies. Authorization happens in requireUser() and in RLS.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let user: Record<string, unknown> | null = null;
  if (supabaseUrl && supabaseKey) {
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    });
    // Verified against the project's published keys; refreshes the session cookies first when the token is about to expire.
    const { data } = await supabase.auth.getClaims();
    user = data?.claims?.sub ? data.claims : null;
  }

  // The landing page has one address: the root, where a signed-out visitor is shown it in place of the boards.
  if (request.method === "GET" && request.nextUrl.pathname === "/landing") {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  if (!user && request.method === "GET" && request.nextUrl.pathname === "/") {
    const rewrite = NextResponse.rewrite(new URL("/landing", request.url), { request });
    response.cookies.getAll().forEach((c) => rewrite.cookies.set(c));
    return rewrite;
  }

  // Someone already signed in has no use for the login page: send them on.
  if (user && request.method === "GET" && request.nextUrl.pathname === "/login") {
    const url = request.nextUrl.clone();
    const next = safeReturnPath(request.nextUrl.searchParams.get("next") ?? undefined);
    const [path, query = ""] = next.split("?");
    url.pathname = path;
    url.search = query ? `?${query}` : "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  // Someone who hasn't saved a name yet (Google's is only offered) is asked for one first, then goes on.
  const { pathname } = request.nextUrl;
  if (user && request.method === "GET" && !hasName(user.user_metadata) && !NAMELESS_OK.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/welcome";
    const next = safeReturnPath(pathname + request.nextUrl.search);
    url.search = next === "/" ? "" : `?next=${encodeURIComponent(next)}`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  // A signed-out visitor following a todo link: carry the path through sign-in.
  if (!user && request.method === "GET" && isTodoPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // With the step an email button asked for, if that is all the query is.
    const withStep = safeReturnPath(pathname + request.nextUrl.search);
    url.search = `?next=${encodeURIComponent(withStep === "/" ? pathname : withStep)}`;
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!api/form-saves/|api/auth/|sw\\.js$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
