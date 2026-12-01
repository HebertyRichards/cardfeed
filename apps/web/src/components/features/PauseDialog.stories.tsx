import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import ptBR from "@/messages/pt-BR.json";
import { PauseDialog } from "./PauseDialog";

const meta = {
  title: "Features/PauseDialog",
  component: PauseDialog,
  args: {
    open: true,
    minResumeAt: "2026-12-16T14:30:00Z",
    maxResumeAt: "2027-06-01T14:30:00Z",
    onOpenChange: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof PauseDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: ptBR.account.errors.EXAM_ATTEMPT_OPEN,
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};

export const WithoutDates: Story = {
  args: {
    minResumeAt: null,
    maxResumeAt: null,
  },
};
