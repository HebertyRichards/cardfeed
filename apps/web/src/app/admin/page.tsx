import { Suspense } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import { requireAdminOnServer } from "@/lib/admin-server";
import { HydrateClient } from "@/server/trpc/server";
import { AdminPageClient } from "./AdminPageClient";
import AdminLoading from "./loading";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdminOnServer();
  const t = await getTranslations("admin.console");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
    robots: { index: false, follow: false },
  };
}

async function AdminConsoleSection({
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
    health: allMessages.health,
    admin: {
      nav: allMessages.admin.nav,
      console: allMessages.admin.console,
    },
    errors: allMessages.errors,
    ui: {
      close: allMessages.ui.close,
      levelPrefix: allMessages.ui.levelPrefix,
    },
  };

  return (
    <HydrateClient>
      <NextIntlClientProvider
        locale={locale}
        timeZone={admin.timeZone}
        messages={clientMessages}
      >
        <AdminPageClient adminEmail={admin.email} />
      </NextIntlClientProvider>
    </HydrateClient>
  );
}

export default async function AdminPage() {
  // Check admin role before Suspense so Next.js responds with HTTP 404 rather than streaming 200.
  const admin = await requireAdminOnServer();
  return (
    <Suspense fallback={<AdminLoading />}>
      <AdminConsoleSection admin={admin} />
    </Suspense>
  );
}
