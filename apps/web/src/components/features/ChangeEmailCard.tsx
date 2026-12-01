"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";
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
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuthErrorCode } from "@/lib/auth-errors";
import { cn } from "@/lib/utils";
import {
  createChangeEmailFormSchema,
  type ChangeEmailFormValues,
} from "@/schema/auth";

const DEFAULT_LABELS = {
  title: "Alterar e-mail",
  description:
    "Enviaremos um link de confirmação para o novo endereço e um aviso para o atual. Nada muda até você confirmar o link.",
  newEmailLabel: "Novo e-mail",
  newEmailPlaceholder: "novo@exemplo.com",
  currentPasswordLabel: "Senha atual",
  currentPasswordPlaceholder: "Confirme com sua senha atual",
  showPassword: "Mostrar senha",
  hidePassword: "Ocultar senha",
  submit: "Enviar link de confirmação",
  submitting: "Enviando...",
  sentTitle: "Verifique a caixa de entrada do novo e-mail",
  sentDescription:
    "Enviamos um link de confirmação para o novo endereço e um aviso para o e-mail atual. O endereço só muda depois que você confirmar o link (válido por 1 hora).",
  noPasswordDescription:
    'Para alterar seu e-mail, defina primeiro uma senha usando "Esqueci minha senha".',
  setPasswordLink: "Definir senha por e-mail",
  emailInvalid: "Informe um e-mail válido.",
  currentPasswordRequired: "Informe sua senha atual.",
  passwordTooLong: "A senha deve ter no máximo 128 caracteres.",
  wrongPasswordError: "Senha atual incorreta.",
  emailInUseError: "Este e-mail já possui uma conta.",
  passwordNotSetError:
    'Esta conta usa login com Google e ainda não tem senha. Use "Esqueci minha senha" para definir uma.',
  genericError: "Não foi possível concluir a solicitação. Tente novamente.",
};

export function ChangeEmailCard({
  hasPassword = true,
  loading = false,
  submitting = false,
  disabled = false,
  sent = false,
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
  sent?: boolean;
  errorCode?: AuthErrorCode | null;
  errorMessage?: string | null;
  resetKey?: number;
  forgotPasswordHref?: string;
  onSubmit?: (values: {
    new_email: string;
    current_password: string;
  }) => void;
  onClearFeedback?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const text = useMemo(() => ({ ...DEFAULT_LABELS, ...labels }), [labels]);

  const schema = useMemo(
    () =>
      createChangeEmailFormSchema({
        emailInvalid: text.emailInvalid,
        currentPasswordRequired: text.currentPasswordRequired,
        passwordTooLong: text.passwordTooLong,
      }),
    [text.currentPasswordRequired, text.emailInvalid, text.passwordTooLong],
  );

  const form = useForm<ChangeEmailFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      new_email: "",
      current_password: "",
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
        </div>
      </section>
    );
  }

  const isBusy = submitting || disabled;
  const isWrongPassword = errorCode === "WRONG_PASSWORD";
  const isEmailInUse = errorCode === "EMAIL_IN_USE";
  const isPasswordNotSet = errorCode === "PASSWORD_NOT_SET";
  const bannerError =
    errorCode && !isWrongPassword && !isEmailInUse
      ? (errorMessage ??
        (isPasswordNotSet ? text.passwordNotSetError : text.genericError))
      : null;

  function handleFormSubmit(values: ChangeEmailFormValues) {
    onSubmit?.({
      new_email: values.new_email.trim(),
      current_password: values.current_password,
    });
  }

  return (
    <section
      aria-labelledby="change-email-heading"
      data-testid="change-email-card"
      className={cn(
        "rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground">
          <Mail className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-1">
          <h2
            id="change-email-heading"
            className="font-display text-xl font-semibold tracking-tight text-card-foreground"
          >
            {text.title}
          </h2>
          <p className="text-sm text-muted-foreground">{text.description}</p>
        </div>
      </div>

      {!hasPassword ? (
        <div
          data-testid="change-email-no-password"
          className="mt-5 space-y-4 rounded-lg border border-border bg-background/60 p-4"
        >
          <p className="text-sm text-foreground">{text.noPasswordDescription}</p>
          <Button asChild variant="outline" className="min-h-12 w-full sm:w-auto">
            <Link href={forgotPasswordHref}>{text.setPasswordLink}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {sent ? (
            <div
              role="status"
              data-testid="change-email-sent"
              className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-3.5 text-sm text-success-text"
            >
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold">{text.sentTitle}</p>
                <p>{text.sentDescription}</p>
              </div>
            </div>
          ) : null}

          {bannerError ? (
            <div
              role="alert"
              data-testid="change-email-error"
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
                name="new_email"
                render={({ field, fieldState }) => (
                  <FormItem>
                    <FormLabel>{text.newEmailLabel}</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        placeholder={text.newEmailPlaceholder}
                        disabled={isBusy}
                        aria-invalid={
                          Boolean(fieldState.error || isEmailInUse) || undefined
                        }
                        className="h-12 text-base md:text-base"
                        {...field}
                        onChange={(event) => {
                          field.onChange(event);
                          if (isEmailInUse || sent) {
                            onClearFeedback?.();
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    {!fieldState.error && isEmailInUse ? (
                      <p
                        role="alert"
                        data-testid="change-email-in-use"
                        className="text-sm font-medium text-destructive"
                      >
                        {errorMessage ?? text.emailInUseError}
                      </p>
                    ) : null}
                  </FormItem>
                )}
              />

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
                          if (isWrongPassword || sent) {
                            onClearFeedback?.();
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                    {!fieldState.error && isWrongPassword ? (
                      <p
                        role="alert"
                        data-testid="change-email-wrong-password"
                        className="text-sm font-medium text-destructive"
                      >
                        {errorMessage ?? text.wrongPasswordError}
                      </p>
                    ) : null}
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
