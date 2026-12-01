import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { ForgotPasswordPageClient } from "./ForgotPasswordPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.forgotPassword");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
    robots: { index: false, follow: false },
  };
}

export default async function ForgotPasswordPage() {
  const [locale, allMessages] = await Promise.all([
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    auth: {
      common: allMessages.auth.common,
      validation: allMessages.auth.validation,
      forgotPassword: allMessages.auth.forgotPassword,
      errors: allMessages.auth.errors,
    },
  };

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <ForgotPasswordPageClient />
    </NextIntlClientProvider>
  );
}
