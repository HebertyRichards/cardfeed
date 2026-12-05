"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  BookOpen,
  GraduationCap,
  LayoutList,
  Library,
  RotateCw,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { cn } from "@/lib/utils";

export type StudyNavDestination =
  | "feed"
  | "review"
  | "words"
  | "decks"
  | "exam"
  | "account";

const MOBILE_TABS = [
  { id: "feed", href: "/feed", icon: LayoutList },
  { id: "review", href: "/review", icon: RotateCw },
  { id: "words", href: "/words", icon: BookOpen },
  { id: "decks", href: "/decks", icon: Library },
  { id: "account", href: "/account", icon: UserRound },
] as const;

const DESKTOP_LINKS = [
  { id: "feed", href: "/feed" },
  { id: "review", href: "/review" },
  { id: "words", href: "/words" },
  { id: "decks", href: "/decks" },
  { id: "exam", href: "/exam" },
  { id: "account", href: "/account" },
] as const;

export function StudyNav({
  active,
  whatsNewSlot,
}: {
  active: StudyNavDestination;
  whatsNewSlot?: ReactNode;
}) {
  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-14 w-full max-w-3xl items-center justify-between gap-2 px-4">
          <Link
            href="/"
            className="inline-flex min-h-11 shrink-0 items-center font-mono text-xs font-semibold uppercase tracking-widest text-primary transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tApp("name")}
          </Link>

          <nav
            aria-label={tNav("primaryLabel")}
            data-testid="desktop-top-nav"
            className="hidden items-center gap-1 md:flex"
          >
            {DESKTOP_LINKS.map((item) => {
              const isActive = active === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-primary font-semibold text-primary-foreground"
                      : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
                  )}
                >
                  {tNav(item.id)}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1">
            <Link
              href="/exam"
              aria-current={active === "exam" ? "page" : undefined}
              title={tNav("exam")}
              className={cn(
                "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden",
                active === "exam"
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "font-medium text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
              <span>{tNav("exam")}</span>
            </Link>

            {whatsNewSlot ?? <WhatsNewHeaderButton />}
          </div>
        </div>
      </header>

      <nav
        aria-label={tNav("primaryLabel")}
        data-testid="mobile-bottom-nav"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="mx-auto flex w-full max-w-xl items-stretch justify-around px-1">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[0.6875rem] leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-transparent",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="truncate">{tNav(item.id)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
