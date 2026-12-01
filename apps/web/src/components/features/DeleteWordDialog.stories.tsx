import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DeleteWordDialog } from "./DeleteWordDialog";

const meta = {
  title: "Features/DeleteWordDialog",
  component: DeleteWordDialog,
  args: {
    open: true,
    onOpenChange: () => {},
    onConfirm: () => {},
    labels: {
      title: 'Remover "serendipity"?',
    },
  },
} satisfies Meta<typeof DeleteWordDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Submitting: Story = {
  args: {
    submitting: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Este card não está disponível na sua fila de estudo.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
  },
};
