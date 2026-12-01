import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AccountPausedNotice } from "./AccountPausedNotice";

const meta = {
  title: "Features/AccountPausedNotice",
  component: AccountPausedNotice,
  parameters: {
    layout: "padded",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AccountPausedNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
