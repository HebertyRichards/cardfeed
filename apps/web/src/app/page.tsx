import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { hasActiveSession } from "@/lib/session";
import { HomePageClient } from "./HomePageClient";
import HomeLoading from "./HomeLoading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home");
  return {
    title: t("pageTitle"),
    description: t("description"),
  };
}

async function HomeLandingSection() {
  const [locale, allMessages] = await Promise.all([
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    home: allMessages.home,
  };

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <HomePageClient />
    </NextIntlClientProvider>
  );
}

export default async function HomePage() {
  if (await hasActiveSession()) {
    redirect("/feed");
  }

  return (
    <Suspense fallback={<HomeLoading />}>
      <HomeLandingSection />
    </Suspense>
  );
}
