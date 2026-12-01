import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChangeEmailCard } from "./ChangeEmailCard";

const meta = {
  title: "Features/ChangeEmailCard",
  component: ChangeEmailCard,
  args: {
    hasPassword: true,
    onSubmit: () => {},
  },
} satisfies Meta<typeof ChangeEmailCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const GoogleOnlyEmpty: Story = {
  args: {
    hasPassword: false,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const WrongPasswordError: Story = {
  args: {
    errorCode: "WRONG_PASSWORD",
    errorMessage: "Senha atual incorreta.",
  },
};

export const EmailInUseError: Story = {
  args: {
    errorCode: "EMAIL_IN_USE",
    errorMessage: "Este e-mail já possui uma conta.",
  },
};

export const SentConfirmation: Story = {
  args: {
    sent: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
