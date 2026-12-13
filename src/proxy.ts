import { NextResponse, type NextRequest } from "next/server";
import {
  GUEST_COOKIE,
  GUEST_COOKIE_MAX_AGE,
  shouldUseSecureCookies,
} from "@/lib/server/auth-flags";

function makeGuestToken() {
  return `g_${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

/**
 * Issues an httpOnly guest identity cookie before the first render so guest
 * progress can be persisted server-side and merged on Google sign-in.
 * Also forwards legacy `/?room=CODE` invite links to the /play route.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let response: NextResponse;

  if (pathname === "/" && request.nextUrl.searchParams.has("room")) {
    const url = request.nextUrl.clone();
    url.pathname = "/play";
    response = NextResponse.redirect(url);
  } else {
    response = NextResponse.next();
  }

  if (!request.cookies.get(GUEST_COOKIE)?.value) {
    response.cookies.set({
      name: GUEST_COOKIE,
      value: makeGuestToken(),
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookies(request),
      path: "/",
      maxAge: GUEST_COOKIE_MAX_AGE,
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!api/auth|api/health|_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|models/|audio/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|glb|mp3|ogg)$).*)",
  ],
};
