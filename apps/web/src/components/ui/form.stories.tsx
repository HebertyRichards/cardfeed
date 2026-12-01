import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useForm } from "react-hook-form";
import { Button } from "./button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./form";
import { Input } from "./input";

function FormExample({
  mode = "default",
}: {
  mode?: "default" | "loading" | "error" | "empty" | "disabled";
}) {
  const form = useForm<{ email: string }>({
    defaultValues: {
      email: mode === "empty" ? "" : "estudante@exemplo.com",
    },
  });

  useEffect(() => {
    if (mode === "error") {
      form.setError("email", {
        type: "manual",
        message: "Informe um e-mail válido.",
      });
    } else {
      form.clearErrors();
    }
  }, [form, mode]);

  const isDisabled = mode === "disabled" || mode === "loading";

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(() => {})}
        className="grid max-w-sm gap-4"
        noValidate
      >
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="voce@exemplo.com"
                  disabled={isDisabled}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Usado para entrar e confirmar sua conta.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" loading={mode === "loading"} disabled={isDisabled}>
          Continuar
        </Button>
      </form>
    </Form>
  );
}

const meta = {
  title: "UI/Form",
  component: FormExample,
} satisfies Meta<typeof FormExample>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { mode: "default" },
};

export const Empty: Story = {
  args: { mode: "empty" },
};

export const Loading: Story = {
  args: { mode: "loading" },
};

export const ErrorState: Story = {
  args: { mode: "error" },
};

export const Disabled: Story = {
  args: { mode: "disabled" },
};
