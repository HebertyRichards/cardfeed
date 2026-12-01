import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Progress } from "./progress";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Progress",
  component: Progress,
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    value: 60,
    "aria-label": "Novos cards de hoje",
  },
};

export const Loading: Story = {
  render: () => <Skeleton className="h-2.5 w-full rounded-full" />,
};

export const ErrorState: Story = {
  args: {
    value: 20,
    indicatorClassName: "bg-destructive",
    "aria-label": "Erro ao salvar progresso",
  },
};

export const Disabled: Story = {
  args: {
    value: 40,
    className: "opacity-50",
    "aria-label": "Progresso desabilitado",
  },
};
