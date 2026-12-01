import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AudioPlayer } from "./AudioPlayer";

const meta = {
  title: "UI/AudioPlayer",
  component: AudioPlayer,
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  args: {
    src: null,
    label: "Could I get a coffee to go, please?",
    caption: "Áudio de catálogo · en-US",
    durationLabel: "0:02",
  },
} satisfies Meta<typeof AudioPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    src: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=",
  },
};

export const Loading: Story = {
  args: {
    loading: true,
  },
};

export const ErrorState: Story = {
  args: {
    error: "Falha ao carregar o áudio do servidor.",
  },
};

export const Disabled: Story = {
  args: {
    disabled: true,
    caption: "Áudio desativado neste modo.",
  },
};
