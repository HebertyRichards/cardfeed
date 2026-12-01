import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { ConfirmEmailChangePageClient } from "./ConfirmEmailChangePageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.confirmEmailChange");
  return {
    title: t("pageTitle"),
    description: t("confirming"),
    robots: { index: false, follow: false },
  };
}

// Never read searchParams.token on the server so the secret token stays out of RSC payloads.
export default async function ConfirmEmailChangePage() {
  const [locale, allMessages] = await Promise.all([
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    auth: {
      confirmEmailChange: allMessages.auth.confirmEmailChange,
      errors: allMessages.auth.errors,
    },
  };

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <ConfirmEmailChangePageClient />
    </NextIntlClientProvider>
  );
}
