import { create } from "zustand";

type AudioPlayerState = {
  activeId: string | null;
  play: (id: string) => void;
  pause: (id?: string) => void;
  toggle: (id: string) => void;
  stopAll: () => void;
};

export const useAudioPlayerStore = create<AudioPlayerState>((set) => ({
  activeId: null,
  play: (id) => set({ activeId: id }),
  pause: (id) =>
    set((state) =>
      id === undefined || state.activeId === id ? { activeId: null } : state,
    ),
  toggle: (id) =>
    set((state) => ({ activeId: state.activeId === id ? null : id })),
  stopAll: () => set({ activeId: null }),
}));
