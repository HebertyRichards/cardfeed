import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminAiUsageOverview } from "./AdminAiUsageOverview";

const SAMPLE_OVERVIEW = {
  days: 30,
  by_plan: [
    {
      plan: "vip" as const,
      calls: 420,
      input_tokens: 185_000,
      output_tokens: 64_000,
      cost_usd: 1.84,
    },
    {
      plan: "free" as const,
      calls: 95,
      input_tokens: 41_000,
      output_tokens: 14_000,
      cost_usd: null,
    },
  ],
  top_users: [
    {
      user_id: "11111111-1111-4111-8111-111111111111",
      email: "heavy-learner@example.com",
      plan: "vip" as const,
      calls: 120,
      input_tokens: 55_000,
      output_tokens: 19_000,
      cost_usd: 0.56,
    },
    {
      user_id: "22222222-2222-4222-8222-222222222222",
      email: "free-user@example.com",
      plan: "free" as const,
      calls: 30,
      input_tokens: 12_000,
      output_tokens: 4_500,
      cost_usd: null,
    },
  ],
};

const meta = {
  title: "Features/AdminAiUsageOverview",
  component: AdminAiUsageOverview,
  args: {
    data: SAMPLE_OVERVIEW,
    days: 30,
    onDaysChange: () => {},
    onInspectUser: () => {},
  },
} satisfies Meta<typeof AdminAiUsageOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    loading: true,
    data: null,
  },
};

export const Empty: Story = {
  args: {
    data: { days: 30, by_plan: [], top_users: [] },
  },
};

export const ErrorState: Story = {
  args: {
    data: null,
    error: "Serviço temporariamente indisponível.",
    onRetry: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
