import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import {
  DEFAULT_STUDY_LANGUAGE,
  loadTodayQueueOnServer,
} from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import { FeedPageClient } from "./FeedPageClient";
import FeedLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("study.feed");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

async function FeedSection() {
  const [, locale, allMessages] = await Promise.all([
    loadTodayQueueOnServer("/feed"),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    study: {
      nav: allMessages.study.nav,
      personalTag: allMessages.study.personalTag,
      registers: allMessages.study.registers,
      usage: allMessages.study.usage,
      audioQuota: allMessages.study.audioQuota,
      tutor: allMessages.study.tutor,
      words: allMessages.study.words,
      progress: allMessages.study.progress,
      feed: allMessages.study.feed,
      report: allMessages.study.report,
      errors: allMessages.study.errors,
    },
    account: {
      pausedNotice: allMessages.account.pausedNotice,
    },
    whatsNew: allMessages.whatsNew,
    errors: allMessages.errors,
    ui: {
      close: allMessages.ui.close,
      levelPrefix: allMessages.ui.levelPrefix,
      textReveal: allMessages.ui.textReveal,
      audio: allMessages.ui.audio,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone="UTC"
        messages={clientMessages}
      >
        <FeedPageClient language={DEFAULT_STUDY_LANGUAGE} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function FeedPage() {
  return (
    <Suspense fallback={<FeedLoading />}>
      <FeedSection />
    </Suspense>
  );
}
