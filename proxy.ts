import type { NextRequest } from "next/server";
import { intlMiddleware } from "@/lib/middleware/intl";
import { updateSession } from "@/lib/supabase/proxy";
import i18nConfig from "./src/i18n-config";

function getPathLocale(pathname: string) {
  const match = pathname.match(
    new RegExp(`^/(${i18nConfig.locales.join("|")})(?=/|$)`, "i"),
  );
  const locale = match?.[1];

  return locale && i18nConfig.locales.includes(locale) ? locale : null;
}

function stripPathLocale(pathname: string, locale: string) {
  const strippedPathname = pathname.replace(
    new RegExp(`^/${locale}(?=/|$)`, "i"),
    "",
  );

  return strippedPathname || "/";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return updateSession(request);
  }

  let response = intlMiddleware(request);

  if (response.headers.get("location")) {
    return response;
  }

  const pathLocale = getPathLocale(pathname);

  if (pathLocale) {
    response = await updateSession(request, {
      pathname: stripPathLocale(pathname, pathLocale),
      redirectPrefix: `/${pathLocale}`,
      response,
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
