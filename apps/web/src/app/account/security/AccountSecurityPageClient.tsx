"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Mail, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { ChangeEmailCard } from "@/components/features/ChangeEmailCard";
import { ChangePasswordCard } from "@/components/features/ChangePasswordCard";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import { useTRPC } from "@/server/trpc/client";

export function AccountSecurityPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const tCommon = useTranslations("auth.common");
  const tValidation = useTranslations("auth.validation");
  const tAccount = useTranslations("auth.account");
  const tSettings = useTranslations("auth.accountSettings");
  const tChangePassword = useTranslations("auth.accountSettings.changePassword");
  const tChangeEmail = useTranslations("auth.accountSettings.changeEmail");
  const tErrors = useTranslations("auth.errors");

  const [passwordErrorCode, setPasswordErrorCode] =
    useState<AuthErrorCode | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordResetKey, setPasswordResetKey] = useState(0);

  const [emailErrorCode, setEmailErrorCode] = useState<AuthErrorCode | null>(
    null,
  );
  const [emailSent, setEmailSent] = useState(false);
  const [emailResetKey, setEmailResetKey] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<
    { kind: "success" } | { kind: "error"; code: AuthErrorCode } | null
  >(null);

  const meQuery = useQuery({
    ...trpc.auth.me.queryOptions(),
    retry: false,
  });

  const resendVerificationMutation = useMutation(
    trpc.auth.resendVerification.mutationOptions({
      onSuccess: () => {
        setResendFeedback({ kind: "success" });
      },
      onError: (error) => {
        setResendFeedback({
          kind: "error",
          code: extractSafeAuthErrorCode(error),
        });
      },
    }),
  );

  const changePasswordMutation = useMutation(
    trpc.auth.changePassword.mutationOptions({
      onSuccess: () => {
        setPasswordErrorCode(null);
        setPasswordSuccess(true);
        setPasswordResetKey((prev) => prev + 1);
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        if (code === "UNAUTHORIZED") {
          queryClient.clear();
          router.replace("/login?next=/account");
          return;
        }
        setPasswordSuccess(false);
        setPasswordErrorCode(code);
        if (code === "PASSWORD_NOT_SET") {
          void meQuery.refetch();
        }
      },
    }),
  );

  const changeEmailMutation = useMutation(
    trpc.auth.changeEmail.mutationOptions({
      onSuccess: () => {
        setEmailErrorCode(null);
        setEmailSent(true);
        setEmailResetKey((prev) => prev + 1);
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        if (code === "UNAUTHORIZED") {
          queryClient.clear();
          router.replace("/login?next=/account");
          return;
        }
        setEmailSent(false);
        setEmailErrorCode(code);
        if (code === "PASSWORD_NOT_SET") {
          void meQuery.refetch();
        }
      },
    }),
  );

  useEffect(() => {
    if (!meQuery.isError) return;
    if (extractSafeAuthErrorCode(meQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/account");
    }
  }, [meQuery.error, meQuery.isError, queryClient, router]);

  const user = meQuery.data;
  const loadErrorMessage = meQuery.isError
    ? tErrors(extractSafeAuthErrorCode(meQuery.error))
    : null;

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex min-h-14 w-full max-w-xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5 sm:flex-nowrap sm:py-0">
          <Link
            href="/"
            className="shrink-0 font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {tApp("name")}
          </Link>

          <nav
            aria-label={tApp("name")}
            className="flex flex-wrap items-center gap-0.5 sm:flex-nowrap sm:gap-1"
          >
            <Link
              href="/feed"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("feed")}
            </Link>
            <Link
              href="/review"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("review")}
            </Link>
            <Link
              href="/words"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("words")}
            </Link>
            <Link
              href="/decks"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("decks")}
            </Link>
            <Link
              href="/exam"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("exam")}
            </Link>
            <Link
              href="/account"
              aria-current="page"
              className="shrink-0 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
            >
              {tNav("account")}
            </Link>
            <WhatsNewHeaderButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {tSettings("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {tSettings("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tSettings("subheading")}
          </p>
        </div>

        {meQuery.isPending ? (
          <div
            aria-label={tSettings("loadingLabel")}
            aria-busy="true"
            className="space-y-5"
          >
            <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-2 h-5 w-52" />
            </section>
            <ChangePasswordCard loading />
            <ChangeEmailCard loading />
          </div>
        ) : meQuery.isError ? (
          <section
            role="alert"
            data-testid="account-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {tSettings("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {loadErrorMessage}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                className="min-h-12"
                onClick={() => {
                  void meQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{tSettings("retry")}</span>
              </Button>
            </div>
          </section>
        ) : user ? (
          <>
            <section
              aria-label={tSettings("currentEmailLabel")}
              data-testid="account-summary"
              className="rounded-xl border border-border bg-card p-5 shadow-xs"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {tSettings("currentEmailLabel")}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <p className="break-all text-base font-semibold text-card-foreground">
                  {user.email}
                </p>
                <Badge variant={user.email_verified ? "success" : "secondary"}>
                  {user.email_verified
                    ? tSettings("verifiedBadge")
                    : tSettings("unverifiedBadge")}
                </Badge>
                <Badge variant={user.plan === "vip" ? "default" : "secondary"}>
                  {user.plan === "vip"
                    ? tAccount("planVip")
                    : tAccount("planFree")}
                </Badge>
              </div>
              {!user.email_verified ? (
                <div className="mt-3 rounded-lg border border-warning/30 bg-warning-soft p-3 text-xs text-warning-text">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      {tAccount("emailUnverified")}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-12"
                      loading={resendVerificationMutation.isPending}
                      onClick={() => {
                        setResendFeedback(null);
                        resendVerificationMutation.mutate();
                      }}
                    >
                      {resendVerificationMutation.isPending
                        ? tAccount("resendingVerification")
                        : tAccount("resendVerification")}
                    </Button>
                  </div>
                  {resendFeedback ? (
                    <p
                      role={resendFeedback.kind === "error" ? "alert" : "status"}
                      className="mt-2 font-medium"
                    >
                      {resendFeedback.kind === "success"
                        ? tAccount("verificationResent")
                        : tErrors(resendFeedback.code)}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>

            <ChangePasswordCard
              hasPassword={user.has_password}
              submitting={changePasswordMutation.isPending}
              success={passwordSuccess}
              errorCode={passwordErrorCode}
              errorMessage={
                passwordErrorCode ? tErrors(passwordErrorCode) : null
              }
              resetKey={passwordResetKey}
              forgotPasswordHref="/forgot-password"
              onClearFeedback={() => {
                setPasswordErrorCode(null);
                setPasswordSuccess(false);
              }}
              onSubmit={(values) => {
                setPasswordErrorCode(null);
                setPasswordSuccess(false);
                changePasswordMutation.mutate(values);
              }}
              labels={{
                title: tChangePassword("title"),
                description: tChangePassword("description"),
                currentPasswordLabel: tChangePassword("currentPasswordLabel"),
                currentPasswordPlaceholder: tChangePassword(
                  "currentPasswordPlaceholder",
                ),
                newPasswordLabel: tChangePassword("newPasswordLabel"),
                newPasswordPlaceholder: tCommon("passwordPlaceholder"),
                confirmPasswordLabel: tChangePassword("confirmPasswordLabel"),
                confirmPasswordPlaceholder: tChangePassword(
                  "confirmPasswordPlaceholder",
                ),
                passwordHint: tCommon("passwordHint"),
                showPassword: tCommon("showPassword"),
                hidePassword: tCommon("hidePassword"),
                submit: tChangePassword("submit"),
                submitting: tChangePassword("submitting"),
                successTitle: tChangePassword("successTitle"),
                successDescription: tChangePassword("successDescription"),
                noPasswordDescription: tChangePassword("noPasswordDescription"),
                setPasswordLink: tChangePassword("setPasswordLink"),
                currentPasswordRequired: tValidation("currentPasswordRequired"),
                passwordTooShort: tValidation("passwordTooShort"),
                passwordTooLong: tValidation("passwordTooLong"),
                passwordsMismatch: tValidation("passwordsMismatch"),
                wrongPasswordError: tErrors("WRONG_PASSWORD"),
                passwordNotSetError: tErrors("PASSWORD_NOT_SET"),
                genericError: tErrors("UNKNOWN_ERROR"),
              }}
            />

            <ChangeEmailCard
              hasPassword={user.has_password}
              submitting={changeEmailMutation.isPending}
              sent={emailSent}
              errorCode={emailErrorCode}
              errorMessage={emailErrorCode ? tErrors(emailErrorCode) : null}
              resetKey={emailResetKey}
              forgotPasswordHref="/forgot-password"
              onClearFeedback={() => {
                setEmailErrorCode(null);
                setEmailSent(false);
              }}
              onSubmit={(values) => {
                setEmailErrorCode(null);
                setEmailSent(false);
                changeEmailMutation.mutate(values);
              }}
              labels={{
                title: tChangeEmail("title"),
                description: tChangeEmail("description"),
                newEmailLabel: tChangeEmail("newEmailLabel"),
                newEmailPlaceholder: tChangeEmail("newEmailPlaceholder"),
                currentPasswordLabel: tChangeEmail("currentPasswordLabel"),
                currentPasswordPlaceholder: tChangeEmail(
                  "currentPasswordPlaceholder",
                ),
                showPassword: tCommon("showPassword"),
                hidePassword: tCommon("hidePassword"),
                submit: tChangeEmail("submit"),
                submitting: tChangeEmail("submitting"),
                sentTitle: tChangeEmail("sentTitle"),
                sentDescription: tChangeEmail("sentDescription"),
                noPasswordDescription: tChangeEmail("noPasswordDescription"),
                setPasswordLink: tChangeEmail("setPasswordLink"),
                emailInvalid: tValidation("emailInvalid"),
                currentPasswordRequired: tValidation("currentPasswordRequired"),
                passwordTooLong: tValidation("passwordTooLong"),
                wrongPasswordError: tErrors("WRONG_PASSWORD"),
                emailInUseError: tErrors("EMAIL_IN_USE"),
                passwordNotSetError: tErrors("PASSWORD_NOT_SET"),
                genericError: tErrors("UNKNOWN_ERROR"),
              }}
            />
          </>
        ) : null}
      </main>
    </div>
  );
}
