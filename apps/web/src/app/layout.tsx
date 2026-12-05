import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  DM_Sans,
  JetBrains_Mono,
} from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/features/LanguageSwitcher";
import { getClientMessages } from "@/i18n/messages";
import { getSiteUrl } from "@/lib/site-url";
import { TRPCReactProvider } from "@/server/trpc/client";
import "./globals.css";

const sansFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  display: "swap",
});

const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display-loaded",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-loaded",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  const siteUrl = getSiteUrl();

  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: {
      default: t("defaultTitle"),
      template: t("titleTemplate"),
    },
    description: t("description"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, layoutMessages] = await Promise.all([
    getLocale(),
    getClientMessages(["localeSwitcher", "errorBoundary"]),
  ]);

  return (
    <html
      lang={locale}
      className={`${sansFont.variable} ${displayFont.variable} ${monoFont.variable}`}
    >
      <body>
        <NextIntlClientProvider
          locale={locale}
          timeZone="UTC"
          messages={layoutMessages}
        >
          <div className="border-b border-border/70 bg-background/95">
            <div className="mx-auto flex w-full max-w-5xl items-center justify-end px-4 py-1.5 sm:px-6">
              <LanguageSwitcher />
            </div>
          </div>
          <TRPCReactProvider>{children}</TRPCReactProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
