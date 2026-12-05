import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DailyProgressHeader } from "./DailyProgressHeader";

const meta = {
  title: "Features/DailyProgressHeader",
  component: DailyProgressHeader,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[28rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    date: "2026-12-01",
    level: "A1",
    language: "en-US",
    releasedToday: 3,
    newLimit: 5,
    reviewsTotal: 4,
  },
} satisfies Meta<typeof DailyProgressHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithCompactQuotas: Story = {
  args: {
    quotas: {
      timeZone: "UTC",
      usage: {
        chat: { used: 3, limit: 20, resets_at: "2026-12-02T00:00:00Z" },
        words: { used: 1, limit: 3, resets_at: "2026-12-02T00:00:00Z" },
      },
      audioQuota: {
        used: 2,
        limit: 10,
        period: "day",
        resets_at: "2026-12-02T00:00:00Z",
        promo_credits: 0,
        promo_expires_at: null,
      },
    },
  },
};

export const WithWeeklyAudioAndPromo: Story = {
  args: {
    quotas: {
      timeZone: "UTC",
      usage: {
        chat: { used: 18, limit: 20, resets_at: "2026-12-02T00:00:00Z" },
        words: { used: 3, limit: 3, resets_at: "2026-12-02T00:00:00Z" },
      },
      audioQuota: {
        used: 10,
        limit: 10,
        period: "week",
        resets_at: "2026-12-08T00:00:00Z",
        promo_credits: 5,
        promo_expires_at: "2026-12-20T00:00:00Z",
      },
    },
  },
};

export const Empty: Story = {
  args: {
    releasedToday: 0,
    newLimit: 5,
    reviewsTotal: 0,
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Serviço temporariamente indisponível. Tente novamente em alguns minutos.",
    onRetry: () => {},
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
