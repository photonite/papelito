import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { createClient } from "@/lib/supabase/server";

/** The sign-in and email-change emails' buttons. Works in any browser: the token hash needs nothing from the browser that asked for it. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  // Use the Host header so the redirect stays on the origin that holds the cookies.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const origin = `${request.nextUrl.protocol}//${host}`;
  const next = safeReturnPath(params.get("next") ?? undefined);
  const type = params.get("type");
  if (tokenHash && (type === "email" || type === "email_change")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    // An email change lands on the Account page, showing the new address.
    if (!error) return NextResponse.redirect(`${origin}${type === "email_change" ? "/account?changed=email" : next}`);
  }
  const back = new URL("/login", origin);
  back.searchParams.set("error", "link");
  if (next !== "/") back.searchParams.set("next", next);
  return NextResponse.redirect(back);
}
