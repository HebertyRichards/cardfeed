import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { loadAccountOnServer } from "@/lib/billing-server";
import { HydrateClient } from "@/server/trpc/server";
import { AccountPageClient } from "./AccountPageClient";
import AccountLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return {
    title: t("pageTitle"),
    description: t("description"),
  };
}

async function AccountSection() {
  const [{ timeZone }, locale, allMessages] = await Promise.all([
    loadAccountOnServer(),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    study: {
      nav: allMessages.study.nav,
    },
    account: allMessages.account,
    auth: {
      account: allMessages.auth.account,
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
        timeZone={timeZone}
        messages={clientMessages}
      >
        <AccountPageClient />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <AccountSection />
    </Suspense>
  );
}
