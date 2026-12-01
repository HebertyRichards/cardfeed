"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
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
  type GoogleCallbackErrorCode,
} from "@/lib/auth-errors";
import { getBrowserTimeZone } from "@/lib/browser-time-zone";
import type { Messages } from "@/lib/i18n";
import { useTRPC } from "@/server/trpc/client";

export function LoginPageClient({
  appName,
  messages,
  initialError,
}: {
  appName: string;
  messages: Messages["auth"];
  initialError: GoogleCallbackErrorCode | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    initialError ? messages.googleErrors[initialError] : null,
  );

  const schema = useMemo(
    () =>
      z.object({
        email: z.email(messages.validation.emailInvalid),
        password: z
          .string()
          .min(10, messages.validation.passwordTooShort)
          .max(128, messages.validation.passwordTooLong),
      }),
    [messages.validation],
  );

  const form = useForm<z.infer<typeof schema>>({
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
        router.replace("/");
        router.refresh();
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        if (code === "INVALID_CREDENTIALS" || code === "UNAUTHORIZED") {
          setFormError(messages.errors.INVALID_CREDENTIALS);
        } else {
          setFormError(messages.errors[code]);
        }
      },
    }),
  );

  const googleStartMutation = useMutation(
    trpc.auth.googleStart.mutationOptions({
      onSuccess: (data) => {
        window.location.assign(data.authorization_url);
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        setFormError(messages.errors[code]);
      },
    }),
  );

  const isBusy = loginMutation.isPending || googleStartMutation.isPending;

  function onSubmit(values: z.infer<typeof schema>) {
    setFormError(null);
    loginMutation.mutate({
      email: values.email.trim(),
      password: values.password,
    });
  }

  function handleGoogleSignIn() {
    setFormError(null);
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
            {appName}
          </Link>
          <h1
            id="login-heading"
            className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
          >
            {messages.login.heading}
          </h1>
          <p className="text-sm text-muted-foreground">
            {messages.login.subheading}
          </p>
        </header>

        {formError ? (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            {formError}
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
                ? messages.common.googleLoading
                : messages.common.googleButton}
            </span>
          </Button>
        </div>

        <div className="my-5 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {messages.common.orDivider}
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
                  <FormLabel>{messages.common.emailLabel}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder={messages.common.emailPlaceholder}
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
                  <FormLabel>{messages.common.passwordLabel}</FormLabel>
                  <div className="relative">
                    <FormControl>
                      <Input
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder={messages.common.passwordPlaceholder}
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
                          ? messages.common.hidePassword
                          : messages.common.showPassword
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

            <Button
              type="submit"
              className="w-full"
              loading={loginMutation.isPending}
              disabled={isBusy}
            >
              {loginMutation.isPending
                ? messages.login.submitting
                : messages.login.submit}
            </Button>
          </form>
        </Form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {messages.login.noAccount}{" "}
          <Link
            href="/signup"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            {messages.login.createAccountLink}
          </Link>
        </p>
      </section>
    </main>
  );
}
