import type { Metadata } from "next";
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { getMessages } from "@/lib/i18n";
import { getSiteUrl } from "@/lib/site-url";
import { TRPCReactProvider } from "@/server/trpc/client";
import "./globals.css";

const sansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  display: "swap",
});

const displayFont = Newsreader({
  subsets: ["latin"],
  variable: "--font-display-loaded",
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-loaded",
  display: "swap",
});

export function generateMetadata(): Metadata {
  const messages = getMessages();
  const siteUrl = getSiteUrl();

  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: {
      default: messages.app.defaultTitle,
      template: messages.app.titleTemplate,
    },
    description: messages.app.description,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${sansFont.variable} ${displayFont.variable} ${monoFont.variable}`}
    >
      <body>
        <TRPCReactProvider>{children}</TRPCReactProvider>
      </body>
    </html>
  );
}
