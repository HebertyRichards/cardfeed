import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { UsagesOut } from "@/schema/feed";
import { AiUsageBadge } from "./AiUsageBadge";

const NORMAL_USAGE: UsagesOut = {
  chat: { used: 4, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
  words: { used: 1, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
};

const LOW_USAGE: UsagesOut = {
  chat: { used: 18, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
  words: { used: 2, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
};

const EXHAUSTED_USAGE: UsagesOut = {
  chat: { used: 20, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
  words: { used: 3, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
};

const meta = {
  title: "Features/AiUsageBadge",
  component: AiUsageBadge,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {
    usage: NORMAL_USAGE,
    timeZone: "America/Sao_Paulo",
  },
} satisfies Meta<typeof AiUsageBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Low: Story = {
  args: {
    usage: LOW_USAGE,
  },
};

export const Exhausted: Story = {
  args: {
    usage: EXHAUSTED_USAGE,
  },
};

export const Loading: Story = {
  args: {
    usage: null,
    loading: true,
  },
};

export const Unavailable: Story = {
  args: {
    usage: null,
    unavailable: true,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
