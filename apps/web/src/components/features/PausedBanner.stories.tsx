import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PausedBanner } from "./PausedBanner";

const meta = {
  title: "Features/PausedBanner",
  component: PausedBanner,
  parameters: {
    layout: "padded",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-xl">
        <Story />
      </div>
    ),
  ],
  args: {
    maxResumeAt: "2027-06-01T14:30:00Z",
  },
} satisfies Meta<typeof PausedBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const WithoutResumeDate: Story = {
  args: {
    maxResumeAt: null,
  },
};
