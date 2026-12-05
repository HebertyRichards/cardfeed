import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { hasActiveSession } from "@/lib/session";
import { SignupPageClient } from "./SignupPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.signup");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

export default async function SignupPage() {
  if (await hasActiveSession()) {
    redirect("/");
  }

  const [locale, allMessages] = await Promise.all([
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    auth: {
      common: allMessages.auth.common,
      validation: allMessages.auth.validation,
      signup: allMessages.auth.signup,
      errors: allMessages.auth.errors,
    },
  };

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <SignupPageClient />
    </NextIntlClientProvider>
  );
}
