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
import ReviewLoading from "./loading";
import { ReviewPageClient } from "./ReviewPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("study.review");
  return {
    title: t("pageTitle"),
    description: t("description"),
  };
}

async function ReviewSection() {
  const [, locale, allMessages] = await Promise.all([
    loadTodayQueueOnServer("/review"),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    study: {
      personalTag: allMessages.study.personalTag,
      registers: allMessages.study.registers,
      tutor: allMessages.study.tutor,
      feed: allMessages.study.feed,
      review: allMessages.study.review,
      report: allMessages.study.report,
      errors: allMessages.study.errors,
    },
    account: {
      pausedNotice: allMessages.account.pausedNotice,
    },
    ui: {
      close: allMessages.ui.close,
      levelPrefix: allMessages.ui.levelPrefix,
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
        <ReviewPageClient language={DEFAULT_STUDY_LANGUAGE} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<ReviewLoading />}>
      <ReviewSection />
    </Suspense>
  );
}
