import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { QuotaBadge } from "./QuotaBadge";

const meta = {
  title: "UI/QuotaBadge",
  component: QuotaBadge,
  args: {
    remaining: 8,
    limit: 10,
    resetLabel: "Renova às 00:00",
  },
} satisfies Meta<typeof QuotaBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LowWithPromo: Story = {
  args: {
    remaining: 2,
    limit: 10,
    tone: "low",
    promoCredits: 3,
    resetLabel: "Renova segunda às 00:00",
  },
};

export const ExhaustedAndPaused: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <QuotaBadge remaining={0} limit={10} tone="exhausted" />
      <QuotaBadge remaining={0} limit={10} tone="paused" />
    </div>
  ),
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Cota indisponível",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
