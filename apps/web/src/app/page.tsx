import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { hasSessionCookie } from "@/lib/session";
import type { AuthUserOutput } from "@/schema/auth";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { getQueryClient, HydrateClient, trpc } from "@/server/trpc/server";
import { HomePageClient } from "./HomePageClient";
import HomeLoading from "./HomeLoading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("health");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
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
  const queryClient = getQueryClient();
  const [, session, locale, allMessages] = await Promise.all([
    queryClient.prefetchQuery(trpc.health.ready.queryOptions()),
    resolveServerSession(),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    health: allMessages.health,
    auth: {
      account: allMessages.auth.account,
      errors: allMessages.auth.errors,
    },
    study: {
      nav: allMessages.study.nav,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone="UTC"
        messages={clientMessages}
      >
        <HomePageClient session={session} />
      </NextIntlClientProvider>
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
