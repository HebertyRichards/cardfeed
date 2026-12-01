import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "./input";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Input",
  component: Input,
  args: {
    type: "email",
    placeholder: "voce@exemplo.com",
    "aria-label": "E-mail",
  },
} satisfies Meta<typeof Input>;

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
  render: () => <Skeleton className="h-10 w-full rounded-md" />,
};

export const ErrorState: Story = {
  args: {
    defaultValue: "email-invalido",
    "aria-invalid": true,
  },
};

export const Disabled: Story = {
  args: {
    defaultValue: "voce@exemplo.com",
    disabled: true,
  },
};
