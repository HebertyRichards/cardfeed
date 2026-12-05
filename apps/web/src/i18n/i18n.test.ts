import { describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import ptBR from "@/messages/pt-BR.json";
import {
  buildLocaleCookieOptions,
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  parseSupportedLocale,
  resolveLocaleFromAcceptLanguage,
  resolveRequestLocale,
  SUPPORTED_LOCALES,
  type AppLocale,
} from "./config";
import {
  formatApiDate,
  formatApiDateTime,
  formatApiRelativeTime,
  formatApiTime,
  parseApiDate,
  parseApiDateTime,
  resolveSafeTimeZone,
} from "./format";
import { pickMessageNamespaces } from "./messages";

const mockCookieSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    set: mockCookieSet,
  })),
}));

import { setLocaleAction } from "./actions";

const MESSAGES_BY_LOCALE: Record<AppLocale, Record<string, unknown>> = {
  "pt-BR": ptBR,
  en,
  es,
};

function collectLeafKeys(
  node: Record<string, unknown>,
  prefix = "",
): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(node)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

describe("i18n message catalogs", () => {
  const baseKeys = collectLeafKeys(ptBR);

  it("has non-empty leaf messages in pt-BR", () => {
    expect(baseKeys.length).toBeGreaterThan(0);
    for (const key of baseKeys) {
      const value = key
        .split(".")
        .reduce<unknown>(
          (acc, segment) => (acc as Record<string, unknown>)[segment],
          ptBR,
        );
      expect(typeof value, `pt-BR key ${key} must be a string`).toBe("string");
      expect(
        (value as string).trim().length,
        `pt-BR key ${key} must be non-empty`,
      ).toBeGreaterThan(0);
    }
  });

  for (const locale of SUPPORTED_LOCALES) {
    it(`${locale} has the exact same key set as pt-BR with no missing or extra keys`, () => {
      const localeKeys = collectLeafKeys(MESSAGES_BY_LOCALE[locale]);
      const baseSet = new Set(baseKeys);
      const localeSet = new Set(localeKeys);

      const missing = baseKeys.filter((key) => !localeSet.has(key));
      const extra = localeKeys.filter((key) => !baseSet.has(key));

      expect(missing, `${locale} is missing keys`).toEqual([]);
      expect(extra, `${locale} has extra keys`).toEqual([]);
      expect(localeKeys).toEqual(baseKeys);

      for (const key of localeKeys) {
        const value = key
          .split(".")
          .reduce<unknown>(
            (acc, segment) => (acc as Record<string, unknown>)[segment],
            MESSAGES_BY_LOCALE[locale],
          );
        expect(typeof value, `${locale} key ${key} must be a string`).toBe(
          "string",
        );
        expect(
          (value as string).trim().length,
          `${locale} key ${key} must be non-empty`,
        ).toBeGreaterThan(0);
      }
    });
  }
});

describe("locale resolution", () => {
  it("accepts only exact supported locales from cookie", () => {
    expect(parseSupportedLocale("pt-BR")).toBe("pt-BR");
    expect(parseSupportedLocale("en")).toBe("en");
    expect(parseSupportedLocale("es")).toBe("es");

    expect(parseSupportedLocale("pt")).toBeNull();
    expect(parseSupportedLocale("pt-br")).toBeNull();
    expect(parseSupportedLocale("en-US")).toBeNull();
    expect(parseSupportedLocale("es-MX")).toBeNull();
    expect(parseSupportedLocale("fr")).toBeNull();
    expect(parseSupportedLocale("")).toBeNull();
    expect(parseSupportedLocale(null)).toBeNull();
    expect(parseSupportedLocale(undefined)).toBeNull();
  });

  it("parses Accept-Language respecting quality weights and order", () => {
    expect(resolveLocaleFromAcceptLanguage("es-MX,es;q=0.9,en;q=0.8")).toBe(
      "es",
    );
    expect(resolveLocaleFromAcceptLanguage("en-US,en;q=0.9")).toBe("en");
    expect(resolveLocaleFromAcceptLanguage("pt-PT,en;q=0.8")).toBe("pt-BR");
    expect(resolveLocaleFromAcceptLanguage("fr-FR,es-419;q=0.7,en;q=0.9")).toBe(
      "en",
    );
    expect(resolveLocaleFromAcceptLanguage("en;q=0,es;q=0.5")).toBe("es");
    expect(resolveLocaleFromAcceptLanguage("fr-FR,de;q=0.9")).toBeNull();
    expect(resolveLocaleFromAcceptLanguage("*")).toBeNull();
    expect(resolveLocaleFromAcceptLanguage("")).toBeNull();
    expect(resolveLocaleFromAcceptLanguage(null)).toBeNull();
  });

  it("prefers valid cookie over Accept-Language, then falls back to pt-BR", () => {
    expect(resolveRequestLocale("es", "en-US,en;q=0.9")).toBe("es");
    expect(resolveRequestLocale("en", "pt-BR,pt;q=0.9")).toBe("en");
    expect(resolveRequestLocale("invalid", "es-AR,es;q=0.9")).toBe("es");
    expect(resolveRequestLocale("en-US", "en-GB,en;q=0.9")).toBe("en");
    expect(resolveRequestLocale(undefined, "fr-FR,de;q=0.8")).toBe(
      DEFAULT_LOCALE,
    );
    expect(resolveRequestLocale(undefined, undefined)).toBe("pt-BR");
  });

  it("builds strict cookie options", () => {
    expect(buildLocaleCookieOptions({ isProduction: true })).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    expect(buildLocaleCookieOptions({ isProduction: false }).secure).toBe(
      false,
    );
  });
});

describe("setLocaleAction", () => {
  it("sets NEXT_LOCALE cookie only for supported locales", async () => {
    mockCookieSet.mockClear();

    const okResult = await setLocaleAction("es");
    expect(okResult).toEqual({ ok: true, locale: "es" });
    expect(mockCookieSet).toHaveBeenCalledTimes(1);
    expect(mockCookieSet).toHaveBeenCalledWith(
      LOCALE_COOKIE_NAME,
      "es",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      }),
    );

    mockCookieSet.mockClear();
    for (const invalid of ["fr", "en-US", "pt", "es-MX", "", "../en"]) {
      const result = await setLocaleAction(invalid);
      expect(result).toEqual({ ok: false });
    }
    expect(mockCookieSet).not.toHaveBeenCalled();
  });
});

describe("pickMessageNamespaces", () => {
  it("returns only requested namespaces and excludes the rest", () => {
    const picked = pickMessageNamespaces(ptBR, ["localeSwitcher"]);
    expect(Object.keys(picked)).toEqual(["localeSwitcher"]);
    expect("auth" in picked).toBe(false);
    expect("study" in picked).toBe(false);
    expect("design" in picked).toBe(false);
  });
});

describe("API date and time zone formatters", () => {
  it("parses valid API calendar dates in UTC and rejects invalid dates", () => {
    const valid = parseApiDate("2026-12-01");
    expect(valid?.toISOString()).toBe("2026-12-01T00:00:00.000Z");

    expect(parseApiDate("2026-02-31")).toBeNull();
    expect(parseApiDate("not-a-date")).toBeNull();
    expect(parseApiDate("")).toBeNull();
  });

  it("parses ISO datetimes and validates API time zones safely", () => {
    expect(parseApiDateTime("2026-12-02T03:00:00Z")?.toISOString()).toBe(
      "2026-12-02T03:00:00.000Z",
    );
    expect(parseApiDateTime("bad-date")).toBeNull();

    expect(resolveSafeTimeZone("America/Sao_Paulo")).toBe("America/Sao_Paulo");
    expect(resolveSafeTimeZone("Invalid/Zone")).toBe("UTC");
    expect(resolveSafeTimeZone(undefined)).toBe("UTC");
  });

  it("delegates calendar dates and datetimes to the next-intl formatter", () => {
    const mockDateTime = vi.fn(() => "formatted-date");

    expect(formatApiDate({ dateTime: mockDateTime }, "2026-12-01")).toBe(
      "formatted-date",
    );
    expect(mockDateTime).toHaveBeenLastCalledWith(
      new Date("2026-12-01T00:00:00.000Z"),
      { dateStyle: "medium", timeZone: "UTC" },
    );

    expect(
      formatApiDateTime(
        { dateTime: mockDateTime },
        "2026-12-02T03:00:00Z",
        "America/Mexico_City",
      ),
    ).toBe("formatted-date");
    expect(mockDateTime).toHaveBeenLastCalledWith(
      new Date("2026-12-02T03:00:00.000Z"),
      {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Mexico_City",
      },
    );

    expect(
      formatApiTime(
        { dateTime: mockDateTime },
        "2026-12-02T03:00:00Z",
        "America/Sao_Paulo",
      ),
    ).toBe("formatted-date");
    expect(mockDateTime).toHaveBeenLastCalledWith(
      new Date("2026-12-02T03:00:00.000Z"),
      {
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
      },
    );

    expect(formatApiDate({ dateTime: mockDateTime }, "invalid")).toBeNull();
    expect(formatApiDateTime({ dateTime: mockDateTime }, "invalid")).toBeNull();
    expect(formatApiTime({ dateTime: mockDateTime }, "invalid")).toBeNull();
  });

  it("delegates future API datetimes to next-intl relativeTime and returns null for past/invalid values", () => {
    const mockRelativeTime = vi.fn(() => "em 10 minutos");
    const nowMs = Date.parse("2026-12-05T14:00:00.000Z");

    expect(
      formatApiRelativeTime(
        { relativeTime: mockRelativeTime },
        "2026-12-05T14:10:00.000Z",
        nowMs,
      ),
    ).toBe("em 10 minutos");
    expect(mockRelativeTime).toHaveBeenLastCalledWith(
      new Date("2026-12-05T14:10:00.000Z"),
      { now: nowMs },
    );

    expect(
      formatApiRelativeTime(
        { relativeTime: mockRelativeTime },
        "2026-12-05T14:00:00.200Z",
        nowMs,
      ),
    ).toBeNull();
    expect(
      formatApiRelativeTime(
        { relativeTime: mockRelativeTime },
        "2026-12-05T13:59:00.000Z",
        nowMs,
      ),
    ).toBeNull();
    expect(
      formatApiRelativeTime(
        { relativeTime: mockRelativeTime },
        "invalid",
        nowMs,
      ),
    ).toBeNull();
  });
});
