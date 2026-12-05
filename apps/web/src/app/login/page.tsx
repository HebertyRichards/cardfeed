import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { getAllServerMessages } from "@/i18n/messages";
import {
  parseGoogleCallbackError,
  parseLoginNotice,
} from "@/lib/auth-errors";
import { resolveSafeNextPath } from "@/lib/safe-redirect";
import { hasActiveSession } from "@/lib/session";
import { LoginPageClient } from "./LoginPageClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.login");
  return {
    title: t("pageTitle"),
    description: t("subheading"),
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[];
    notice?: string | string[];
    next?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = resolveSafeNextPath(rawNext);

  if (await hasActiveSession()) {
    redirect(nextPath);
  }

  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError = parseGoogleCallbackError(rawError);
  const rawNotice = Array.isArray(params.notice)
    ? params.notice[0]
    : params.notice;
  const initialNotice = parseLoginNotice(rawNotice);
  const [locale, allMessages] = await Promise.all([
    getLocale(),
    getAllServerMessages(),
  ]);

  const clientMessages = {
    app: { name: allMessages.app.name },
    auth: {
      common: allMessages.auth.common,
      validation: allMessages.auth.validation,
      login: allMessages.auth.login,
      errors: allMessages.auth.errors,
      googleErrors: allMessages.auth.googleErrors,
    },
  };

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={clientMessages}
    >
      <LoginPageClient
        initialError={initialError}
        initialNotice={initialNotice}
        nextPath={nextPath}
      />
    </NextIntlClientProvider>
  );
}
