"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import {
  readTokenFromWindow,
  stripTokenFromWindowUrl,
} from "@/lib/url-token";
import { useTRPC } from "@/server/trpc/client";

const emptySubscribe = () => () => {};

export function ConfirmEmailChangePageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const hasSubmittedRef = useRef(false);

  const tApp = useTranslations("app");
  const tConfirm = useTranslations("auth.confirmEmailChange");
  const tErrors = useTranslations("auth.errors");

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [token] = useState<string | null>(() => readTokenFromWindow());
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);

  const confirmMutation = useMutation(
    trpc.auth.confirmEmailChange.mutationOptions({
      onSuccess: () => {
        queryClient.clear();
        router.replace("/login?notice=email_changed");
        router.refresh();
      },
      onError: (error) => {
        setErrorCode(extractSafeAuthErrorCode(error));
      },
    }),
  );

  const { mutate } = confirmMutation;

  // Strip the single-use token from the browser URL before firing the confirmation request.
  useEffect(() => {
    stripTokenFromWindowUrl();

    if (!token || hasSubmittedRef.current) {
      return;
    }

    hasSubmittedRef.current = true;
    mutate({ token });
  }, [mutate, token]);

  const isMissing = isClient && token === null;
  const isConfirming = !isClient || (!isMissing && errorCode === null);
  const isInvalidLink = isMissing || errorCode === "INVALID_TOKEN";
  const isEmailInUse = errorCode === "EMAIL_IN_USE";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <section
        aria-labelledby="confirm-email-change-heading"
        className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8"
      >
        <header className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {tApp("name")}
          </Link>
          <h1
            id="confirm-email-change-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {tConfirm("heading")}
          </h1>
        </header>

        <div className="mt-6">
          {isConfirming ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="confirm-email-loading"
              className="flex items-center gap-3 rounded-lg border border-border bg-background/60 p-4 text-sm text-foreground"
            >
              <Loader2
                className="size-4 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>{tConfirm("confirming")}</span>
            </div>
          ) : (
            <div
              className="space-y-5"
              data-testid={
                isEmailInUse
                  ? "confirm-email-in-use"
                  : isInvalidLink
                    ? "confirm-email-invalid"
                    : "confirm-email-error"
              }
            >
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm text-danger-text"
              >
                <XCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {isEmailInUse ? (
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {tConfirm("emailInUseTitle")}
                    </p>
                    <p>{tConfirm("emailInUseDescription")}</p>
                  </div>
                ) : isInvalidLink ? (
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {tConfirm("invalidLinkTitle")}
                    </p>
                    <p>{tConfirm("invalidLinkDescription")}</p>
                  </div>
                ) : errorCode ? (
                  <p>{tErrors(errorCode)}</p>
                ) : null}
              </div>

              <div className="flex flex-col gap-2.5">
                <Button asChild className="min-h-12 w-full">
                  <Link href="/account">{tConfirm("goToAccount")}</Link>
                </Button>
                <Button asChild variant="outline" className="min-h-12 w-full">
                  <Link href="/login">{tConfirm("goToLogin")}</Link>
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
