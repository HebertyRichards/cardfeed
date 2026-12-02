import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminUserDetailPanel } from "./AdminUserDetailPanel";

const SAMPLE_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "learner@example.com",
  role: "user" as const,
  email_verified: true,
  created_at: "2026-10-15T10:00:00Z",
  plan: "vip" as const,
  status: "active" as const,
  current_period_end: "2027-01-15T10:00:00Z",
  levels: [{ language: "en-US", level: "B1" as const }],
};

const SAMPLE_USAGE = {
  days: 30,
  by_feature: [
    {
      feature: "tutor" as const,
      calls: 18,
      input_tokens: 9200,
      output_tokens: 3100,
      cost_usd: 0.042,
    },
    {
      feature: "word" as const,
      calls: 4,
      input_tokens: 1200,
      output_tokens: 600,
      cost_usd: null,
    },
    {
      feature: "speech" as const,
      calls: 6,
      input_tokens: 1800,
      output_tokens: 450,
      cost_usd: 0.008,
    },
  ],
  by_day: [
    { day: "2026-12-01", calls: 6, cost_usd: 0.015 },
    { day: "2026-11-30", calls: 4, cost_usd: null },
  ],
};

const meta = {
  title: "Features/AdminUserDetailPanel",
  component: AdminUserDetailPanel,
  args: {
    user: SAMPLE_USER,
    usage: SAMPLE_USAGE,
    usageDays: 30,
    onUsageDaysChange: () => {},
    onGrantCourtesy: () => {},
    onRequestEndCourtesy: () => {},
    onGrantPromo: () => {},
  },
} satisfies Meta<typeof AdminUserDetailPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const EmptySelection: Story = {
  args: {
    user: null,
    usage: null,
  },
};

export const Loading: Story = {
  args: {
    userLoading: true,
  },
};

export const ErrorState: Story = {
  args: {
    userError: "Registro não encontrado.",
    onRetryUser: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
