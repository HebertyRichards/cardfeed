import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Skeleton",
  component: Skeleton,
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="w-72 space-y-3">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-12 w-full rounded-xl" />
    </div>
  ),
};

export const Loading: Story = {
  render: () => <Skeleton className="h-4 w-48" aria-busy="true" />,
};

export const ErrorFallback: Story = {
  render: () => (
    <div className="w-72 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text">
      Falha ao carregar o conteúdo.
    </div>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Skeleton className="h-4 w-48 animate-none opacity-40" />
  ),
};
