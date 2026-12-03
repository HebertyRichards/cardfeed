import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { loadDecksOnServer } from "@/lib/decks-server";
import { DEFAULT_STUDY_LANGUAGE } from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import { DecksPageClient } from "./DecksPageClient";
import DecksLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("decks");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

async function DecksSection() {
  const [, locale, allMessages] = await Promise.all([
    loadDecksOnServer("/decks"),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    study: {
      nav: allMessages.study.nav,
    },
    account: {
      pausedNotice: allMessages.account.pausedNotice,
    },
    whatsNew: allMessages.whatsNew,
    decks: allMessages.decks,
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
        <DecksPageClient defaultLanguage={DEFAULT_STUDY_LANGUAGE} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function DecksPage() {
  return (
    <Suspense fallback={<DecksLoading />}>
      <DecksSection />
    </Suspense>
  );
}
