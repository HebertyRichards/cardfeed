import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { loadAccountOnServer } from "@/lib/account-server";
import { HydrateClient } from "@/server/trpc/server";
import { AccountSecurityPageClient } from "./AccountSecurityPageClient";
import AccountLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.accountSettings");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
    robots: { index: false, follow: false },
  };
}

async function AccountSection() {
  const [, locale, allMessages] = await Promise.all([
    loadAccountOnServer(),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    study: {
      nav: allMessages.study.nav,
    },
    auth: {
      common: allMessages.auth.common,
      validation: allMessages.auth.validation,
      account: allMessages.auth.account,
      accountSettings: allMessages.auth.accountSettings,
      errors: allMessages.auth.errors,
    },
    whatsNew: allMessages.whatsNew,
    errors: allMessages.errors,
    ui: {
      close: allMessages.ui.close,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone="UTC"
        messages={clientMessages}
      >
        <AccountSecurityPageClient />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function AccountSecurityPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AccountSection />
    </Suspense>
  );
}
