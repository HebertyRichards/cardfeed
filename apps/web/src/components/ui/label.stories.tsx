import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "./input";
import { Label } from "./label";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Label",
  component: Label,
  args: {
    children: "E-mail",
  },
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="grid max-w-sm gap-2">
      <Label {...args} htmlFor="story-label-default" />
      <Input id="story-label-default" placeholder="voce@exemplo.com" />
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-10 w-full rounded-md" />
    </div>
  ),
};

export const ErrorState: Story = {
  render: (args) => (
    <div className="grid max-w-sm gap-2">
      <Label
        {...args}
        htmlFor="story-label-error"
        className="text-destructive"
      />
      <Input id="story-label-error" aria-invalid="true" defaultValue="invalido" />
    </div>
  ),
};

export const Disabled: Story = {
  render: (args) => (
    <div className="group grid max-w-sm gap-2" data-disabled="true">
      <Label {...args} htmlFor="story-label-disabled" />
      <Input id="story-label-disabled" disabled defaultValue="voce@exemplo.com" />
    </div>
  ),
};
