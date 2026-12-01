"use server";

import { cookies } from "next/headers";
import {
  buildLocaleCookieOptions,
  LOCALE_COOKIE_NAME,
  parseSupportedLocale,
  type AppLocale,
} from "./config";

export type SetLocaleActionResult =
  | { ok: true; locale: AppLocale }
  | { ok: false };

export async function setLocaleAction(
  nextLocale: string,
): Promise<SetLocaleActionResult> {
  const locale = parseSupportedLocale(nextLocale);
  if (!locale) {
    return { ok: false };
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, locale, buildLocaleCookieOptions());
  return { ok: true, locale };
}
