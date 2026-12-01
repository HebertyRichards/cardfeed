import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";

const meta = {
  title: "UI/Button",
  component: Button,
  args: {
    children: "Continuar estudo",
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button>Primário</Button>
      <Button variant="secondary">Secundário</Button>
      <Button variant="outline">Contorno</Button>
      <Button variant="ghost">Fantasma</Button>
      <Button variant="destructive">Destrutivo</Button>
      <Button variant="link">Link</Button>
    </div>
  ),
};

export const Loading: Story = {
  args: {
    loading: true,
    children: "Enviando...",
  },
};

export const ErrorState: Story = {
  args: {
    variant: "destructive",
    children: "Tentar novamente",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    children: "Exame bloqueado",
  },
};
