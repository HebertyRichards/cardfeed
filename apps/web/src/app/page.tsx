import { Suspense } from "react";
import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { hasSessionCookie } from "@/lib/session";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import type { AuthUserOutput } from "@/schema/auth";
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

async function resolveServerSession(): Promise<{
  signedIn: boolean;
  user: AuthUserOutput | null;
}> {
  const hasCookie = await hasSessionCookie();
  if (!hasCookie) {
    return { signedIn: false, user: null };
  }

  try {
    const ctx = await createTRPCContext();
    const caller = createCaller(ctx);
    const user = await caller.auth.me();
    return { signedIn: true, user };
  } catch {
    return { signedIn: true, user: null };
  }
}

async function HealthStatusSection() {
  const messages = getMessages();
  const queryClient = getQueryClient();
  const [, session] = await Promise.all([
    queryClient.prefetchQuery(trpc.health.ready.queryOptions()),
    resolveServerSession(),
  ]);

  return (
    <HydrateClient>
      <HomePageClient
        appName={messages.app.name}
        messages={messages.health}
        authMessages={messages.auth}
        studyNavMessages={messages.study.nav}
        session={session}
      />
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
