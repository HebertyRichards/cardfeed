import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ReportCardDialog } from "./ReportCardDialog";

const meta = {
  title: "Features/ReportCardDialog",
  component: ReportCardDialog,
  args: {
    open: true,
    onOpenChange: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof ReportCardDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const RateLimitError: Story = {
  args: {
    error:
      "Você atingiu o limite diário de denúncias. Tente novamente amanhã.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
