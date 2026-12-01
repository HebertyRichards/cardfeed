import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";
import { Skeleton } from "./skeleton";

const meta = {
  title: "UI/Avatar",
  component: Avatar,
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Avatar size="lg" ring="unseen">
        <AvatarFallback>EN</AvatarFallback>
      </Avatar>
      <Avatar size="lg" ring="active">
        <AvatarFallback>A1</AvatarFallback>
      </Avatar>
      <Avatar size="lg" ring="seen">
        <AvatarFallback>CF</AvatarFallback>
      </Avatar>
    </div>
  ),
};

export const Loading: Story = {
  render: () => <Skeleton className="size-14 rounded-full" />,
};

export const ErrorFallback: Story = {
  render: () => (
    <Avatar size="lg" ring="unseen">
      <AvatarImage src="https://invalid.local/avatar.png" alt="Usuário" />
      <AvatarFallback>CF</AvatarFallback>
    </Avatar>
  ),
};

export const Disabled: Story = {
  render: () => (
    <Avatar size="lg" ring="seen" className="opacity-50 grayscale">
      <AvatarFallback>PA</AvatarFallback>
    </Avatar>
  ),
};
