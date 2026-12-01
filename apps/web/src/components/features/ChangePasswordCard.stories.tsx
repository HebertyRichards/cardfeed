import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChangePasswordCard } from "./ChangePasswordCard";

const meta = {
  title: "Features/ChangePasswordCard",
  component: ChangePasswordCard,
  args: {
    hasPassword: true,
    onSubmit: () => {},
  },
} satisfies Meta<typeof ChangePasswordCard>;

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

export const RateLimitError: Story = {
  args: {
    errorCode: "TOO_MANY_REQUESTS",
    errorMessage: "Muitas tentativas. Tente novamente mais tarde.",
  },
};

export const Success: Story = {
  args: {
    success: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
