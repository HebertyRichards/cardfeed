"use client";

import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function AdminShellHeader({
  activeSection,
  adminEmail,
  className,
}: {
  activeSection: "console" | "content" | "queue";
  adminEmail?: string;
  className?: string;
}) {
  const tApp = useTranslations("app");
  const tAdmin = useTranslations("admin.nav");

  return (
    <header
      className={cn(
        "sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/admin"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            <span>{tApp("name")}</span>
          </Link>
          <Badge variant="outline" className="shrink-0">
            <Shield className="size-3" aria-hidden="true" />
            <span>{tAdmin("badge")}</span>
          </Badge>
          {adminEmail ? (
            <span className="hidden truncate text-xs text-muted-foreground md:inline">
              {adminEmail}
            </span>
          ) : null}
        </div>

        <nav
          aria-label={tAdmin("ariaLabel")}
          className="flex flex-wrap items-center gap-1"
        >
          <Link
            href="/admin"
            aria-current={activeSection === "console" ? "page" : undefined}
            className={cn(
              "inline-flex min-h-12 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeSection === "console"
                ? "bg-secondary font-semibold text-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {tAdmin("console")}
          </Link>
          <Link
            href="/admin/content"
            aria-current={activeSection === "content" ? "page" : undefined}
            className={cn(
              "inline-flex min-h-12 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeSection === "content"
                ? "bg-secondary font-semibold text-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {tAdmin("content")}
          </Link>
          <Link
            href="/admin/queue"
            aria-current={activeSection === "queue" ? "page" : undefined}
            className={cn(
              "inline-flex min-h-12 items-center rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeSection === "queue"
                ? "bg-secondary font-semibold text-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {tAdmin("queue")}
          </Link>
          <Link
            href="/feed"
            className="inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{tAdmin("backToApp")}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
