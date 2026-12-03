import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import {
  DEFAULT_STUDY_LANGUAGE,
  loadPersonalWordsOnServer,
} from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import WordsLoading from "./loading";
import { WordsPageClient } from "./WordsPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("study.words");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

async function WordsSection() {
  const [, locale, allMessages] = await Promise.all([
    loadPersonalWordsOnServer(),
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
      errors: allMessages.study.errors,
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
        <WordsPageClient language={DEFAULT_STUDY_LANGUAGE} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function WordsPage() {
  return (
    <Suspense fallback={<WordsLoading />}>
      <WordsSection />
    </Suspense>
  );
}
