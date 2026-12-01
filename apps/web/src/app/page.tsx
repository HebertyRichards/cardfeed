import { Suspense } from "react";
import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { getQueryClient, HydrateClient, trpc } from "@/server/trpc/server";
import { HomePageClient } from "./HomePageClient";
import HomeLoading from "./loading";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.health.pageTitle,
    description: messages.health.subheading,
  };
}

async function HealthStatusSection() {
  const messages = getMessages();
  const queryClient = getQueryClient();
  await queryClient.prefetchQuery(trpc.health.ready.queryOptions());

  return (
    <HydrateClient>
      <HomePageClient appName={messages.app.name} messages={messages.health} />
    </HydrateClient>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeLoading />}>
      <HealthStatusSection />
    </Suspense>
  );
}
