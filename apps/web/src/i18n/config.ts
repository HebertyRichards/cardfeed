export const SUPPORTED_LOCALES = ["pt-BR", "en", "es"] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "pt-BR";

export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const LOCALE_LABELS: Readonly<Record<AppLocale, string>> = {
  "pt-BR": "pt-BR",
  en: "English",
  es: "Español",
};

const SUPPORTED_LOCALE_SET: ReadonlySet<string> = new Set(SUPPORTED_LOCALES);

export function parseSupportedLocale(
  value: string | null | undefined,
): AppLocale | null {
  if (!value) {
    return null;
  }
  return SUPPORTED_LOCALE_SET.has(value) ? (value as AppLocale) : null;
}

function matchLanguageTag(rawTag: string): AppLocale | null {
  const normalized = rawTag.trim().toLowerCase();
  if (!normalized || normalized === "*") {
    return null;
  }

  const primary = normalized.split("-")[0];
  if (primary === "pt") {
    return "pt-BR";
  }
  if (primary === "en") {
    return "en";
  }
  if (primary === "es") {
    return "es";
  }
  return null;
}

export function resolveLocaleFromAcceptLanguage(
  header: string | null | undefined,
): AppLocale | null {
  if (!header || !header.trim()) {
    return null;
  }

  const candidates: Array<{ locale: AppLocale; quality: number; index: number }> =
    [];

  const entries = header.split(",");
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]?.trim();
    if (!entry) {
      continue;
    }

    const [rawTag, ...params] = entry.split(";");
    const locale = matchLanguageTag(rawTag ?? "");
    if (!locale) {
      continue;
    }

    let quality = 1;
    let validQuality = true;

    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key?.trim().toLowerCase() === "q") {
        const parsed = Number(value?.trim());
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
          validQuality = false;
        } else {
          quality = parsed;
        }
        break;
      }
    }

    if (!validQuality || quality <= 0) {
      continue;
    }

    candidates.push({ locale, quality, index });
  }

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((a, b) => b.quality - a.quality || a.index - b.index);
  return candidates[0]?.locale ?? null;
}

export function resolveRequestLocale(
  cookieValue: string | null | undefined,
  acceptLanguage: string | null | undefined,
): AppLocale {
  return (
    parseSupportedLocale(cookieValue) ??
    resolveLocaleFromAcceptLanguage(acceptLanguage) ??
    DEFAULT_LOCALE
  );
}

export function buildLocaleCookieOptions(options?: {
  isProduction?: boolean;
}) {
  return {
    httpOnly: true,
    secure: options?.isProduction ?? process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
  };
}
