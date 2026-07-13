const locales = ["es", "en"] as const;
type Locale = (typeof locales)[number];
const defaultLocale: Locale = "es";

const countryToLang: Record<string, Locale> = {
  AR: "es",
  CL: "es",
  CO: "es",
  ES: "es",
  MX: "es",
  PE: "es",
  CA: "en",
  US: "en",
};

function isSupportedLocale(value: string | null | undefined): value is Locale {
  return locales.includes(value as Locale);
}

function parseAcceptLanguage(header: string) {
  return header
    .split(",")
    .map((entry) => {
      const [rawLanguage, rawQuality] = entry.trim().split(";q=");
      const quality = rawQuality ? Number.parseFloat(rawQuality) : 1;

      return {
        language: rawLanguage?.toLowerCase() || "",
        quality: Number.isFinite(quality) ? quality : 0,
      };
    })
    .filter((entry) => entry.language)
    .sort((left, right) => right.quality - left.quality);
}

function matchSupportedLanguage(language: string) {
  if (isSupportedLocale(language)) {
    return language;
  }

  const baseLanguage = language.split("-")[0];
  return isSupportedLocale(baseLanguage) ? baseLanguage : null;
}

export function detectLanguage(request: Request) {
  const { pathname } = new URL(request.url);
  const pathLocale = pathname.split("/")[1];

  if (isSupportedLocale(pathLocale)) {
    return pathLocale;
  }

  const country = request.headers.get("x-vercel-ip-country")?.toUpperCase();
  if (country && countryToLang[country]) {
    return countryToLang[country];
  }

  const acceptLanguage = request.headers.get("accept-language") || "";

  for (const { language } of parseAcceptLanguage(acceptLanguage)) {
    const matched = matchSupportedLanguage(language);

    if (matched) {
      return matched;
    }
  }

  return defaultLocale;
}
