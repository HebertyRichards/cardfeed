import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Toast } from "./Toast";

const meta = {
  title: "UI/Toast",
  component: Toast,
  decorators: [
    (Story) => (
      <div className="w-80 sm:w-96">
        <Story />
      </div>
    ),
  ],
  args: {
    message: "Obrigado! Este card foi sinalizado para revisão.",
    tone: "success",
    durationMs: 0,
    onDismiss: () => {},
  },
} satisfies Meta<typeof Toast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};

export const ErrorState: Story = {
  args: {
    tone: "error",
    message:
      "Você atingiu o limite diário de denúncias. Tente novamente amanhã.",
  },
};

export const InfoState: Story = {
  args: {
    tone: "info",
    message: "Este card permanece na sua fila de estudo.",
  },
};
