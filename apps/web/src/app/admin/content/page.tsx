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
  await requireAdminOnServer();
  const t = await getTranslations("admin.content");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
    robots: { index: false, follow: false },
  };
}

async function AdminContentSection({
  admin,
}: {
  admin: { email: string; timeZone: string };
}) {
  const [locale, allMessages] = await Promise.all([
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

export default async function AdminContentPage() {
  // Check admin role before Suspense so Next.js responds with HTTP 404 rather than streaming 200.
  const admin = await requireAdminOnServer();
  return (
    <Suspense fallback={<AdminContentLoading />}>
      <AdminContentSection admin={admin} />
    </Suspense>
  );
}
