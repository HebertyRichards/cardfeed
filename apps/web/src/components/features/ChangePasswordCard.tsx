"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, KeyRound } from "lucide-react";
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
import type { AuthErrorCode } from "@/lib/auth-errors";
import { cn } from "@/lib/utils";
import {
  createChangePasswordFormSchema,
  type ChangePasswordFormValues,
} from "@/schema/auth";

const DEFAULT_LABELS = {
  title: "Alterar senha",
  description:
    "Sua sessão atual continua ativa e todas as outras sessões serão desconectadas.",
  currentPasswordLabel: "Senha atual",
  currentPasswordPlaceholder: "Digite sua senha atual",
  newPasswordLabel: "Nova senha",
  newPasswordPlaceholder: "Mínimo de 10 caracteres",
  confirmPasswordLabel: "Confirmar nova senha",
  confirmPasswordPlaceholder: "Repita a nova senha",
  passwordHint: "Use entre 10 e 128 caracteres.",
  showPassword: "Mostrar senha",
  hidePassword: "Ocultar senha",
  submit: "Atualizar senha",
  submitting: "Atualizando...",
  successTitle: "Senha atualizada",
  successDescription:
    "Sua senha foi alterada e as outras sessões foram encerradas.",
  noPasswordDescription:
    'Sua conta usa login com Google e ainda não tem uma senha definida. Use "Esqueci minha senha" para criar uma senha por e-mail.',
  setPasswordLink: "Definir senha por e-mail",
  currentPasswordRequired: "Informe sua senha atual.",
  passwordTooShort: "A senha deve ter pelo menos 10 caracteres.",
  passwordTooLong: "A senha deve ter no máximo 128 caracteres.",
  passwordsMismatch: "As senhas não coincidem.",
  wrongPasswordError: "Senha atual incorreta.",
  passwordNotSetError:
    'Esta conta usa login com Google e ainda não tem senha. Use "Esqueci minha senha" para definir uma.',
  genericError: "Não foi possível concluir a solicitação. Tente novamente.",
};

export function ChangePasswordCard({
  hasPassword = true,
  loading = false,
  submitting = false,
  disabled = false,
  success = false,
  errorCode = null,
  errorMessage = null,
  resetKey = 0,
  forgotPasswordHref = "/forgot-password",
  onSubmit,
  onClearFeedback,
  labels,
  className,
}: {
  hasPassword?: boolean;
  loading?: boolean;
  submitting?: boolean;
  disabled?: boolean;
  success?: boolean;
  errorCode?: AuthErrorCode | null;
  errorMessage?: string | null;
  resetKey?: number;
  forgotPasswordHref?: string;
  onSubmit?: (values: {
    current_password: string;
    new_password: string;
  }) => void;
  onClearFeedback?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const text = useMemo(() => ({ ...DEFAULT_LABELS, ...labels }), [labels]);

  const schema = useMemo(
    () =>
      createChangePasswordFormSchema({
        currentPasswordRequired: text.currentPasswordRequired,
        passwordTooShort: text.passwordTooShort,
        passwordTooLong: text.passwordTooLong,
        passwordsMismatch: text.passwordsMismatch,
      }),
    [
      text.currentPasswordRequired,
      text.passwordTooLong,
      text.passwordTooShort,
      text.passwordsMismatch,
    ],
  );

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });

  useEffect(() => {
    if (resetKey > 0) {
      form.reset();
    }
  }, [form, resetKey]);

  if (loading) {
    return (
      <section
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6",
          className,
        )}
      >
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-2 h-4 w-full max-w-sm" />
        <div className="mt-5 space-y-4">
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      </section>
    );
  }

  const isBusy = submitting || disabled;
  const isWrongPassword = errorCode === "WRONG_PASSWORD";
  const isPasswordNotSet = errorCode === "PASSWORD_NOT_SET";
  const bannerError =
    errorCode && !isWrongPassword
      ? (errorMessage ??
        (isPasswordNotSet ? text.passwordNotSetError : text.genericError))
      : null;

  function handleFormSubmit(values: ChangePasswordFormValues) {
    onSubmit?.({
      current_password: values.current_password,
      new_password: values.new_password,
    });
  }

  return (
    <section
      aria-labelledby="change-password-heading"
      data-testid="change-password-card"
      className={cn(
        "rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
          <KeyRound className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <h2
            id="change-password-heading"
            className="font-display text-xl font-semibold tracking-tight text-card-foreground"
          >
            {text.title}
          </h2>
          <p className="text-sm text-muted-foreground">{text.description}</p>
        </div>
      </div>

      {!hasPassword ? (
        <div
          data-testid="change-password-no-password"
          className="mt-5 space-y-4 rounded-lg border border-border bg-background/60 p-4"
        >
          <p className="text-sm text-foreground">{text.noPasswordDescription}</p>
          <Button asChild variant="outline" className="min-h-12 w-full sm:w-auto">
            <Link href={forgotPasswordHref}>{text.setPasswordLink}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {success ? (
            <div
              role="status"
              data-testid="change-password-success"
              className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-3.5 text-sm text-success-text"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold">{text.successTitle}</p>
                <p>{text.successDescription}</p>
              </div>
            </div>
          ) : null}

          {bannerError ? (
            <div
              role="alert"
              data-testid="change-password-error"
              className="space-y-3 rounded-lg border border-destructive/30 bg-danger-soft p-3.5 text-sm text-danger-text"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>{bannerError}</p>
              </div>
              {isPasswordNotSet ? (
                <Button asChild variant="outline" className="min-h-12 w-full sm:w-auto">
                  <Link href={forgotPasswordHref}>{text.setPasswordLink}</Link>
                </Button>
              ) : null}
            </div>
          ) : null}

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(handleFormSubmit)}
              className="space-y-4"
              noValidate
            >
              <FormField
                control={form.control}
                name="current_password"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{text.currentPasswordLabel}</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="current-password"
                        placeholder={text.currentPasswordPlaceholder}
                        showLabel={text.showPassword}
                        hideLabel={text.hidePassword}
                        disabled={isBusy}
                        aria-invalid={
                          Boolean(fieldState.error || isWrongPassword) ||
                          undefined
                        }
                        {...field}
                        onChange={(event) => {
                          field.onChange(event);
                          if (isWrongPassword || success) {
                            onClearFeedback?.();
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    {!fieldState.error && isWrongPassword ? (
                      <p
                        role="alert"
                        data-testid="change-password-wrong-password"
                        className="text-sm font-medium text-destructive"
                      >
                        {errorMessage ?? text.wrongPasswordError}
                      </p>
                    ) : null}
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="new_password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{text.newPasswordLabel}</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="new-password"
                        placeholder={text.newPasswordPlaceholder}
                        showLabel={text.showPassword}
                        hideLabel={text.hidePassword}
                        disabled={isBusy}
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>{text.passwordHint}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="confirm_password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{text.confirmPasswordLabel}</FormLabel>
                    <FormControl>
                      <PasswordInput
                        autoComplete="new-password"
                        placeholder={text.confirmPasswordPlaceholder}
                        showLabel={text.showPassword}
                        hideLabel={text.hidePassword}
                        disabled={isBusy}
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
                loading={submitting}
                disabled={isBusy}
              >
                {submitting ? text.submitting : text.submit}
              </Button>
            </form>
          </Form>
        </div>
      )}
    </section>
  );
}
