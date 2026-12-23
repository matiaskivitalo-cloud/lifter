import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "lifter_session";

const PUBLIC_PATHS = ["/login", "/manifest.json", "/icon-192.svg", "/icon-512.svg"];
const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/health", "/api/sync/health"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/exercises/") ||
    pathname === "/favicon.ico" ||
    PUBLIC_PATHS.includes(pathname) ||
    PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token || !token.includes(".")) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
