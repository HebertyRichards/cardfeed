import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Badge } from "./badge";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Badge",
  component: Badge,
  args: {
    children: "Novo card",
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Badge>Novo card</Badge>
      <Badge variant="secondary">Em revisão</Badge>
      <Badge variant="success">VIP</Badge>
      <Badge variant="warning">Pausada</Badge>
      <Badge variant="outline">en-US</Badge>
    </div>
  ),
};

export const Loading: Story = {
  render: () => <Skeleton className="h-5 w-20 rounded-full" />,
};

export const ErrorState: Story = {
  args: {
    variant: "destructive",
    children: "Falha",
  },
};

export const Disabled: Story = {
  args: {
    variant: "secondary",
    className: "opacity-50",
    children: "Bloqueado",
  },
};
