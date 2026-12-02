import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { AudioQuotaOut } from "@/schema/quota";
import { AudioQuotaBadge } from "./AudioQuotaBadge";

const DAILY_QUOTA: AudioQuotaOut = {
  period: "day",
  used: 2,
  limit: 10,
  resets_at: "2026-12-02T03:00:00Z",
  promo_credits: 0,
  promo_expires_at: null,
};

const WEEKLY_WITH_PROMO: AudioQuotaOut = {
  period: "week",
  used: 9,
  limit: 10,
  resets_at: "2026-12-07T03:00:00Z",
  promo_credits: 5,
  promo_expires_at: "2026-12-20T15:00:00Z",
};

const EXHAUSTED_QUOTA: AudioQuotaOut = {
  period: "day",
  used: 10,
  limit: 10,
  resets_at: "2026-12-02T03:00:00Z",
  promo_credits: 0,
  promo_expires_at: null,
};

const PAUSED_QUOTA: AudioQuotaOut = {
  period: "week",
  used: 0,
  limit: 0,
  resets_at: "2026-12-07T03:00:00Z",
  promo_credits: 0,
  promo_expires_at: null,
};

const meta = {
  title: "Features/AudioQuotaBadge",
  component: AudioQuotaBadge,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    quota: DAILY_QUOTA,
    timeZone: "America/Sao_Paulo",
  },
} satisfies Meta<typeof AudioQuotaBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WeeklyWithPromo: Story = {
  args: {
    quota: WEEKLY_WITH_PROMO,
  },
};

export const Exhausted: Story = {
  args: {
    quota: EXHAUSTED_QUOTA,
  },
};

export const Paused: Story = {
  args: {
    quota: PAUSED_QUOTA,
  },
};

export const Loading: Story = {
  args: {
    quota: null,
    loading: true,
  },
};

export const Unavailable: Story = {
  args: {
    quota: null,
    unavailable: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
