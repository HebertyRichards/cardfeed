import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { requireAdminOnServer } from "@/lib/admin-server";
import { HydrateClient } from "@/server/trpc/server";
import { AdminQueuePageClient } from "./AdminQueuePageClient";
import AdminQueueLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdminOnServer();
  const t = await getTranslations("admin.queue");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
    robots: { index: false, follow: false },
  };
}

async function AdminQueueSection({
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
      queue: allMessages.admin.queue,
    },
    decks: {
      categories: allMessages.decks.categories,
      verdicts: allMessages.decks.verdicts,
      registers: allMessages.decks.registers,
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
        <AdminQueuePageClient adminEmail={admin.email} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default async function AdminQueuePage() {
  // Check admin role before Suspense so Next.js responds with HTTP 404 rather than streaming 200.
  const admin = await requireAdminOnServer();
  return (
    <Suspense fallback={<AdminQueueLoading />}>
      <AdminQueueSection admin={admin} />
    </Suspense>
  );
}
