"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
  type GoogleCallbackErrorCode,
  type LoginNoticeCode,
} from "@/lib/auth-errors";
import { getBrowserTimeZone } from "@/lib/browser-time-zone";
import { createLoginFormSchema, type LoginFormValues } from "@/schema/auth";
import { useTRPC } from "@/server/trpc/client";

type LoginErrorState =
  | { source: "google"; code: GoogleCallbackErrorCode }
  | { source: "auth"; code: AuthErrorCode };

export function LoginPageClient({
  initialError,
  initialNotice = null,
  nextPath = "/",
}: {
  initialError: GoogleCallbackErrorCode | null;
  initialNotice?: LoginNoticeCode | null;
  nextPath?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tCommon = useTranslations("auth.common");
  const tValidation = useTranslations("auth.validation");
  const tLogin = useTranslations("auth.login");
  const tErrors = useTranslations("auth.errors");
  const tGoogleErrors = useTranslations("auth.googleErrors");

  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<LoginNoticeCode | null>(initialNotice);
  const [formError, setFormError] = useState<LoginErrorState | null>(
    initialError ? { source: "google", code: initialError } : null,
  );

  const schema = useMemo(
    () =>
      createLoginFormSchema({
        emailInvalid: tValidation("emailInvalid"),
        passwordTooShort: tValidation("passwordTooShort"),
        passwordTooLong: tValidation("passwordTooLong"),
      }),
    [tValidation],
  );

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const loginMutation = useMutation(
    trpc.auth.login.mutationOptions({
      onSuccess: () => {
        queryClient.clear();
        router.replace(nextPath);
        router.refresh();
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        setFormError({
          source: "auth",
          code:
            code === "INVALID_CREDENTIALS" || code === "UNAUTHORIZED"
              ? "INVALID_CREDENTIALS"
              : code,
        });
      },
    }),
  );

  const googleStartMutation = useMutation(
    trpc.auth.googleStart.mutationOptions({
      onSuccess: (data) => {
        window.location.assign(data.authorization_url);
      },
      onError: (error) => {
        setFormError({
          source: "auth",
          code: extractSafeAuthErrorCode(error),
        });
      },
    }),
  );

  const isBusy = loginMutation.isPending || googleStartMutation.isPending;

  const formErrorText = formError
    ? formError.source === "google"
      ? tGoogleErrors(formError.code)
      : tErrors(formError.code)
    : null;

  function onSubmit(values: LoginFormValues) {
    setFormError(null);
    setNotice(null);
    loginMutation.mutate({
      email: values.email.trim(),
      password: values.password,
    });
  }

  function handleGoogleSignIn() {
    setFormError(null);
    setNotice(null);
    googleStartMutation.mutate({ time_zone: getBrowserTimeZone() });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <section
        aria-labelledby="login-heading"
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
            id="login-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {tLogin("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tLogin("subheading")}
          </p>
        </header>

        {notice ? (
          <div
            role="status"
            data-testid="login-notice"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success-text"
          >
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p>{tLogin(`notices.${notice}`)}</p>
          </div>
        ) : null}

        {formErrorText ? (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            {formErrorText}
          </p>
        ) : null}

        <div className="mt-6">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            loading={googleStartMutation.isPending}
            disabled={isBusy}
            onClick={handleGoogleSignIn}
          >
            {!googleStartMutation.isPending ? (
              <svg
                className="size-4"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.47-1.71 4.31-5.27 4.31-3.17 0-5.76-2.63-5.76-5.89s2.59-5.89 5.76-5.89c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.08 14.68 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.62-3.64 8.62-8.77 0-.59-.07-1.04-.14-1.93z"
                />
              </svg>
            ) : null}
            <span>
              {googleStartMutation.isPending
                ? tCommon("googleLoading")
                : tCommon("googleButton")}
            </span>
          </Button>
        </div>

        <div className="my-5 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {tCommon("orDivider")}
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{tCommon("emailLabel")}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder={tCommon("emailPlaceholder")}
                      disabled={isBusy}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{tCommon("passwordLabel")}</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder={tCommon("passwordPlaceholder")}
                        disabled={isBusy}
                        className="pr-10"
                        {...field}
                      />
                    </FormControl>
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? tCommon("hidePassword")
                          : tCommon("showPassword")
                      }
                      disabled={isBusy}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end">
              <Link
                href="/forgot-password"
                className="inline-flex min-h-12 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {tLogin("forgotPasswordLink")}
              </Link>
            </div>

            <Button
              type="submit"
              className="w-full"
              loading={loginMutation.isPending}
              disabled={isBusy}
            >
              {loginMutation.isPending ? tLogin("submitting") : tLogin("submit")}
            </Button>
          </form>
        </Form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {tLogin("noAccount")}{" "}
          <Link
            href="/signup"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {tLogin("createAccountLink")}
          </Link>
        </p>
      </section>
    </main>
  );
}
