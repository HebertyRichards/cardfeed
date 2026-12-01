import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PasswordInput } from "./PasswordInput";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/PasswordInput",
  component: PasswordInput,
  args: {
    placeholder: "Mínimo de 10 caracteres",
    "aria-label": "Senha",
    showLabel: "Mostrar senha",
    hideLabel: "Ocultar senha",
  },
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    value: "",
    readOnly: true,
  },
};

export const Loading: Story = {
  render: () => <Skeleton className="h-12 w-full rounded-md" />,
};

export const ErrorState: Story = {
  args: {
    defaultValue: "curta",
    "aria-invalid": true,
  },
};

export const Disabled: Story = {
  args: {
    defaultValue: "senha-muito-segura",
    disabled: true,
  },
};
