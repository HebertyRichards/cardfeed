import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { getAllServerMessages } from "@/i18n/messages";
import { loadDeckEditorOnServer } from "@/lib/decks-server";
import { DEFAULT_STUDY_LANGUAGE } from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import { DeckEditorPageClient } from "./DeckEditorPageClient";
import DeckEditorLoading from "./loading";

export const dynamic = "force-dynamic";

const DeckIdParamSchema = z.uuid();

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("decks.editor");
  return {
    title: t("pageTitle"),
  };
}

async function DeckEditorSection({ deckId }: { deckId: string }) {
  const [, locale, allMessages] = await Promise.all([
    loadDeckEditorOnServer(deckId),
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
        <DeckEditorPageClient
          deckId={deckId}
          defaultLanguage={DEFAULT_STUDY_LANGUAGE}
        />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default async function DeckEditorPage({
  params,
}: {
  params: Promise<{ deckId: string }>;
}) {
  const { deckId } = await params;
  const parsed = DeckIdParamSchema.safeParse(deckId);
  if (!parsed.success) {
    notFound();
  }

  return (
    <Suspense fallback={<DeckEditorLoading />}>
      <DeckEditorSection deckId={parsed.data} />
    </Suspense>
  );
}
