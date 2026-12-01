import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getClientMessages } from "@/i18n/messages";
import { DesignPageClient } from "./DesignPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("design");
  return {
    title: t("pageTitle"),
    description: t("subtitle"),
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function DesignPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const [locale, clientMessages] = await Promise.all([
    getLocale(),
    getClientMessages(["design", "ui"]),
  ]);

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <DesignPageClient />
    </NextIntlClientProvider>
  );
}
