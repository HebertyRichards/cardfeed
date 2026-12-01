"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import { useTRPC } from "@/server/trpc/client";

type VerifyState =
  | { status: "missing" }
  | { status: "verifying" }
  | { status: "success" }
  | { status: "error"; code: AuthErrorCode };

export function VerifyEmailPageClient({ token }: { token: string | null }) {
  const trpc = useTRPC();
  const hasSubmittedRef = useRef(false);

  const tApp = useTranslations("app");
  const tCommon = useTranslations("auth.common");
  const tVerify = useTranslations("auth.verifyEmail");
  const tErrors = useTranslations("auth.errors");

  const [state, setState] = useState<VerifyState>(() =>
    token ? { status: "verifying" } : { status: "missing" },
  );

  const verifyMutation = useMutation(
    trpc.auth.verifyEmail.mutationOptions({
      onSuccess: () => {
        setState({ status: "success" });
      },
      onError: (error) => {
        setState({
          status: "error",
          code: extractSafeAuthErrorCode(error),
        });
      },
    }),
  );

  const { mutate } = verifyMutation;

  useEffect(() => {
    if (!token || hasSubmittedRef.current) {
      return;
    }
    hasSubmittedRef.current = true;
    mutate({ token });
  }, [mutate, token]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <section
        aria-labelledby="verify-email-heading"
        className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8"
      >
        <header className="space-y-1.5">
          <Link
            href="/"
            className="inline-block font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {tApp("name")}
          </Link>
          <h1
            id="verify-email-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {tVerify("heading")}
          </h1>
        </header>

        <div className="mt-6">
          {state.status === "verifying" ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-3 rounded-lg border border-border bg-background/60 p-4 text-sm text-foreground"
            >
              <Loader2
                className="size-4 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>{tVerify("verifying")}</span>
            </div>
          ) : null}

          {state.status === "success" ? (
            <div className="space-y-5">
              <div
                role="status"
                className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-4 text-sm text-success-text"
              >
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">{tVerify("successTitle")}</p>
                  <p>{tVerify("successDescription")}</p>
                </div>
              </div>
              <Button asChild className="w-full">
                <Link href="/">{tCommon("backHome")}</Link>
              </Button>
            </div>
          ) : null}

          {state.status === "missing" || state.status === "error" ? (
            <div className="space-y-5">
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm text-danger-text"
              >
                <XCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  {state.status === "missing"
                    ? tVerify("missingToken")
                    : tErrors(state.code)}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/login">{tVerify("goToLogin")}</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/">{tCommon("backHome")}</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
