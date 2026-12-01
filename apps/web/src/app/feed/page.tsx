import { Suspense } from "react";
import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import {
  DEFAULT_STUDY_LANGUAGE,
  loadTodayQueueOnServer,
} from "@/lib/srs-server";
import { HydrateClient } from "@/server/trpc/server";
import { FeedPageClient } from "./FeedPageClient";
import FeedLoading from "./loading";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.study.feed.pageTitle,
    description: messages.study.feed.subheading,
  };
}

async function FeedSection() {
  await loadTodayQueueOnServer("/feed");
  const messages = getMessages();

  return (
    <HydrateClient>
      <FeedPageClient
        appName={messages.app.name}
        language={DEFAULT_STUDY_LANGUAGE}
        messages={messages.study}
        uiMessages={messages.ui}
      />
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
