import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Checkbox } from "./checkbox";
import { Label } from "./label";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Checkbox",
  component: Checkbox,
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      <Checkbox {...args} id="story-checkbox-default" />
      <Label htmlFor="story-checkbox-default">Aceito os termos da pausa</Label>
    </div>
  ),
};

export const Checked: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      <Checkbox {...args} id="story-checkbox-checked" defaultChecked />
      <Label htmlFor="story-checkbox-checked">Aceito os termos da pausa</Label>
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Skeleton className="size-5 rounded-[5px]" />
      <Skeleton className="h-4 w-40" />
    </div>
  ),
};

export const ErrorState: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      <Checkbox {...args} id="story-checkbox-error" aria-invalid="true" />
      <Label htmlFor="story-checkbox-error" className="text-destructive">
        Aceito os termos da pausa
      </Label>
    </div>
  ),
};

export const Disabled: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      <Checkbox {...args} id="story-checkbox-disabled" disabled />
      <Label htmlFor="story-checkbox-disabled">Aceito os termos da pausa</Label>
    </div>
  ),
};
