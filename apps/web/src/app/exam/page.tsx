import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { loadExamStatusOnServer } from "@/lib/exam-server";
import { DEFAULT_STUDY_LANGUAGE } from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import { ExamPageClient } from "./ExamPageClient";
import ExamLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("exam");
  return {
    title: t("pageTitle"),
    description: t("description"),
  };
}

async function ExamSection() {
  const [, locale, allMessages] = await Promise.all([
    loadExamStatusOnServer(),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    study: {
      nav: allMessages.study.nav,
    },
    exam: allMessages.exam,
    account: {
      pausedNotice: allMessages.account.pausedNotice,
    },
    whatsNew: allMessages.whatsNew,
    errors: allMessages.errors,
    ui: {
      close: allMessages.ui.close,
      levelPrefix: allMessages.ui.levelPrefix,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone="UTC"
        messages={clientMessages}
      >
        <ExamPageClient language={DEFAULT_STUDY_LANGUAGE} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function ExamPage() {
  return (
    <Suspense fallback={<ExamLoading />}>
      <ExamSection />
    </Suspense>
  );
}
