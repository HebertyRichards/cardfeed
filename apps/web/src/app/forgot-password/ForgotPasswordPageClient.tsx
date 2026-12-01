"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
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
} from "@/lib/auth-errors";
import {
  createForgotPasswordFormSchema,
  type ForgotPasswordFormValues,
} from "@/schema/auth";
import { useTRPC } from "@/server/trpc/client";

export function ForgotPasswordPageClient() {
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tCommon = useTranslations("auth.common");
  const tValidation = useTranslations("auth.validation");
  const tForgot = useTranslations("auth.forgotPassword");
  const tErrors = useTranslations("auth.errors");

  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<AuthErrorCode | null>(null);

  const schema = useMemo(
    () =>
      createForgotPasswordFormSchema({
        emailInvalid: tValidation("emailInvalid"),
      }),
    [tValidation],
  );

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
    },
  });

  const forgotMutation = useMutation(
    trpc.auth.forgotPassword.mutationOptions({
      onSuccess: () => {
        setFormError(null);
        setSubmitted(true);
      },
      onError: (error) => {
        setFormError(extractSafeAuthErrorCode(error));
      },
    }),
  );

  function onSubmit(values: ForgotPasswordFormValues) {
    setFormError(null);
    forgotMutation.mutate({ email: values.email.trim() });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
      <section
        aria-labelledby="forgot-password-heading"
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
            id="forgot-password-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {tForgot("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tForgot("subheading")}
          </p>
        </header>

        {submitted ? (
          <div className="mt-6 space-y-5" data-testid="forgot-password-sent">
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-4 text-sm text-success-text"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">{tForgot("sentTitle")}</p>
                <p>{tForgot("sentDescription")}</p>
              </div>
            </div>
            <Button asChild className="min-h-12 w-full">
              <Link href="/login">{tForgot("backToLogin")}</Link>
            </Button>
          </div>
        ) : (
          <>
            {formError ? (
              <p
                role="alert"
                data-testid="forgot-password-error"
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
                          disabled={forgotMutation.isPending}
                          className="h-12 text-base md:text-base"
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
                  loading={forgotMutation.isPending}
                  disabled={forgotMutation.isPending}
                >
                  {forgotMutation.isPending
                    ? tForgot("submitting")
                    : tForgot("submit")}
                </Button>
              </form>
            </Form>

            <div className="mt-4 text-center">
              <Link
                href="/login"
                className="inline-flex min-h-12 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                {tForgot("backToLogin")}
              </Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
