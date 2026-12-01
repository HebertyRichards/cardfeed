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
