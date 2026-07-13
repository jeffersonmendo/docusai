import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { getSupabaseBrowserConfig } from "./env";

const authPaths = new Set(["/login", "/register"]);
const publicPathPrefixes = ["/share"];

type UpdateSessionOptions = {
  pathname?: string;
  redirectPrefix?: string;
  response?: NextResponse;
};

function isPublicPath(pathname: string) {
  return (
    pathname === "/" ||
    authPaths.has(pathname) ||
    publicPathPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  );
}

const isProtectedPath = (pathname: string) => !isPublicPath(pathname);

function prefixedPath(pathname: string, prefix = "") {
  if (!prefix) {
    return pathname;
  }

  return pathname === "/" ? prefix : `${prefix}${pathname}`;
}

export async function updateSession(
  request: NextRequest,
  options: UpdateSessionOptions = {},
) {
  const config = getSupabaseBrowserConfig();
  const pathname = options.pathname || request.nextUrl.pathname;
  const redirectPrefix = options.redirectPrefix || "";
  const response = options.response || NextResponse.next({ request });

  if (!config) {
    if (isProtectedPath(pathname)) {
      return NextResponse.redirect(
        new URL(prefixedPath("/login", redirectPrefix), request.url),
      );
    }

    return response;
  }

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        cookiesToSet.forEach(({ name, value, options: cookieOptions }) => {
          response.cookies.set(name, value, cookieOptions);
        });
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(!error && data?.claims?.sub);

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const redirectUrl = new URL(
      prefixedPath("/login", redirectPrefix),
      request.url,
    );
    redirectUrl.searchParams.set(
      "next",
      prefixedPath(pathname, redirectPrefix),
    );
    return NextResponse.redirect(redirectUrl);
  }

  if (isAuthenticated && authPaths.has(pathname)) {
    return NextResponse.redirect(
      new URL(prefixedPath("/", redirectPrefix), request.url),
    );
  }

  return response;
}
