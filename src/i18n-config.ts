import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import type { NextRequest } from "next/server";
import { detectLanguage } from "./utilities/intl";

export const locales = ["es", "en"] as const;

export type Locale = (typeof locales)[number];

export interface Config {
  locales: readonly string[];
  defaultLocale: string;
  localeCookie?: string;
  localeDetector?: ((request: NextRequest, config: Config) => string) | false;
  prefixDefault?: boolean;
  noPrefix?: boolean;
  basePath?: string;
  serverSetCookie?: "if-empty" | "always" | "never";
  cookieOptions?: Partial<ResponseCookie>;
}

export const defaultLocale: Locale = "es";
export const localeCookie = "NEXT_LOCALE";

export function isSupportedLocale(
  value: string | null | undefined,
): value is Locale {
  return locales.includes(value as Locale);
}

export function normalizeLocale(value: string | null | undefined): Locale {
  const normalized = value?.toLowerCase().split(",")[0]?.split("-")[0];
  return isSupportedLocale(normalized) ? normalized : defaultLocale;
}

const i18nConfig: Config = {
  locales,
  defaultLocale,
  localeCookie,
  prefixDefault: true,
  localeDetector: (request: NextRequest) => detectLanguage(request),
};

export default i18nConfig;
