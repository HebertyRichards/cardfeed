import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import {
  LOCALE_COOKIE_NAME,
  parseSupportedLocale,
  resolveRequestLocale,
} from "./config";
import { loadLocaleMessages } from "./messages";

export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const overrideLocale = parseSupportedLocale(explicitLocale);

  const locale =
    overrideLocale ??
    (await (async () => {
      const [cookieStore, headerStore] = await Promise.all([
        cookies(),
        headers(),
      ]);
      return resolveRequestLocale(
        cookieStore.get(LOCALE_COOKIE_NAME)?.value,
        headerStore.get("accept-language"),
      );
    })());

  return {
    locale,
    messages: await loadLocaleMessages(locale),
    timeZone: "UTC",
  };
});
