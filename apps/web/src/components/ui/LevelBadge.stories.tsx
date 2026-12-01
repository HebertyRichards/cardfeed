import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LevelBadge } from "./LevelBadge";

const meta = {
  title: "UI/LevelBadge",
  component: LevelBadge,
  args: {
    level: "A1",
    language: "en-US",
  },
} satisfies Meta<typeof LevelBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <LevelBadge level="A1" language="en-US" />
      <LevelBadge level="A2" language="en-US" />
      <LevelBadge level="B1" language="en-US" />
      <LevelBadge level="B2" language="en-US" />
      <LevelBadge level="C1" language="en-US" />
      <LevelBadge level="C2" language="en-US" />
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
    error: "Nível indisponível",
  },
};

export const Disabled: Story = {
  args: {
    level: "B2",
    disabled: true,
  },
};
