import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminShellHeader } from "./AdminShellHeader";

const meta = {
  title: "Features/AdminShellHeader",
  component: AdminShellHeader,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    activeSection: "content",
    adminEmail: "admin@cardfeed.example",
  },
} satisfies Meta<typeof AdminShellHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ContentActive: Story = {};

export const ConsoleActive: Story = {
  args: {
    activeSection: "console",
  },
};

export const QueueActive: Story = {
  args: {
    activeSection: "queue",
  },
};

export const WithoutEmail: Story = {
  args: {
    adminEmail: undefined,
  },
};
