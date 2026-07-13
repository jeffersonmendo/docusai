import i18nConfig, { type Locale } from "@/i18n-config";

export function stripLocaleFromPathname(pathname: string) {
  const segments = pathname.split("/");
  const firstSegment = segments[1];

  if (i18nConfig.locales.includes(firstSegment as Locale)) {
    const strippedPathname = `/${segments.slice(2).join("/")}`.replace(
      /\/$/,
      "",
    );

    return strippedPathname || "/";
  }

  return pathname;
}

export function withLocalePathname(locale: Locale, pathname: string) {
  const strippedPathname = stripLocaleFromPathname(pathname);
  return strippedPathname === "/"
    ? `/${locale}`
    : `/${locale}${strippedPathname}`;
}
