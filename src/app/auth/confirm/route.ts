import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { createClient } from "@/lib/supabase/server";

/** The sign-in email's button. Works in any browser: the token hash needs nothing from the browser that asked for it. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  // Use the Host header so the redirect stays on the origin that holds the cookies.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const origin = `${request.nextUrl.protocol}//${host}`;
  const next = safeReturnPath(params.get("next") ?? undefined);
  if (tokenHash && params.get("type") === "email") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  const back = new URL("/login", origin);
  back.searchParams.set("error", "link");
  if (next !== "/") back.searchParams.set("next", next);
  return NextResponse.redirect(back);
}
