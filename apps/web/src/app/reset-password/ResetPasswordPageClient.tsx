"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Skeleton } from "@/components/ui/skeleton";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import {
  readTokenFromWindow,
  stripTokenFromWindowUrl,
} from "@/lib/url-token";
import {
  createResetPasswordFormSchema,
  type ResetPasswordFormValues,
} from "@/schema/auth";
import { useTRPC } from "@/server/trpc/client";

const emptySubscribe = () => () => {};

export function ResetPasswordPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tCommon = useTranslations("auth.common");
  const tValidation = useTranslations("auth.validation");
  const tReset = useTranslations("auth.resetPassword");
  const tErrors = useTranslations("auth.errors");

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [token] = useState<string | null>(() => readTokenFromWindow());
  const [formError, setFormError] = useState<AuthErrorCode | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);

  // Strip the single-use token from the browser URL immediately on mount.
  useEffect(() => {
    stripTokenFromWindowUrl();
  }, []);

  const schema = useMemo(
    () =>
      createResetPasswordFormSchema({
        passwordTooShort: tValidation("passwordTooShort"),
        passwordTooLong: tValidation("passwordTooLong"),
        passwordsMismatch: tValidation("passwordsMismatch"),
      }),
    [tValidation],
  );

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      password: "",
      confirm_password: "",
    },
  });

  const resetMutation = useMutation(
    trpc.auth.resetPassword.mutationOptions({
      onSuccess: () => {
        queryClient.clear();
        router.replace("/login?notice=password_reset");
        router.refresh();
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        if (code === "INVALID_TOKEN") {
          setTokenInvalid(true);
          setFormError(null);
          return;
        }
        setFormError(code);
      },
    }),
  );

  function onSubmit(values: ResetPasswordFormValues) {
    if (!token) {
      setTokenInvalid(true);
      return;
    }
    setFormError(null);
    resetMutation.mutate({
      token,
      password: values.password,
    });
  }

  const showInvalidLink = isClient && (tokenInvalid || token === null);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <section
        aria-labelledby="reset-password-heading"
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
            id="reset-password-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {tReset("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tReset("subheading")}
          </p>
        </header>

        {!isClient ? (
          <div
            aria-label={tReset("loadingLabel")}
            aria-busy="true"
            className="mt-6 space-y-4"
          >
            <Skeleton className="h-12 w-full rounded-md" />
            <Skeleton className="h-12 w-full rounded-md" />
            <Skeleton className="h-12 w-full rounded-md" />
          </div>
        ) : showInvalidLink ? (
          <div className="mt-6 space-y-5" data-testid="reset-password-invalid">
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-danger-soft p-4 text-sm text-danger-text"
            >
              <XCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">{tReset("invalidLinkTitle")}</p>
                <p>{tReset("invalidLinkDescription")}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <Button asChild className="min-h-12 w-full">
                <Link href="/forgot-password">{tReset("requestNewLink")}</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-12 w-full">
                <Link href="/login">{tReset("backToLogin")}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {formError ? (
              <p
                role="alert"
                data-testid="reset-password-error"
                className="mt-5 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
              >
                {tErrors(formError)}
              </p>
            ) : null}

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="mt-6 space-y-4"
                noValidate
              >
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tReset("newPasswordLabel")}</FormLabel>
                      <FormControl>
                        <PasswordInput
                          autoComplete="new-password"
                          placeholder={tCommon("passwordPlaceholder")}
                          showLabel={tCommon("showPassword")}
                          hideLabel={tCommon("hidePassword")}
                          disabled={resetMutation.isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        {tCommon("passwordHint")}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="confirm_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{tReset("confirmPasswordLabel")}</FormLabel>
                      <FormControl>
                        <PasswordInput
                          autoComplete="new-password"
                          placeholder={tReset("confirmPasswordPlaceholder")}
                          showLabel={tCommon("showPassword")}
                          hideLabel={tCommon("hidePassword")}
                          disabled={resetMutation.isPending}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="min-h-12 w-full"
                  loading={resetMutation.isPending}
                  disabled={resetMutation.isPending}
                >
                  {resetMutation.isPending
                    ? tReset("submitting")
                    : tReset("submit")}
                </Button>
              </form>
            </Form>
          </>
        )}
      </section>
    </main>
  );
}
