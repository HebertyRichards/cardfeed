import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { requireAdminOnServer } from "@/lib/admin-server";
import { HydrateClient } from "@/server/trpc/server";
import { ContentPageClient } from "./ContentPageClient";
import AdminContentLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.content");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

async function AdminContentSection() {
  const [admin, locale, allMessages] = await Promise.all([
    requireAdminOnServer(),
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    admin: {
      nav: allMessages.admin.nav,
      content: allMessages.admin.content,
    },
    errors: allMessages.errors,
    ui: {
      close: allMessages.ui.close,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone={admin.timeZone}
        messages={clientMessages}
      >
        <ContentPageClient adminEmail={admin.email} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default function AdminContentPage() {
  return (
    <Suspense fallback={<AdminContentLoading />}>
      <AdminContentSection />
    </Suspense>
  );
}
