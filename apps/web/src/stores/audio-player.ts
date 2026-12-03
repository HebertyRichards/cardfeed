import { create } from "zustand";

type AudioPlayerState = {
  activeId: string | null;
  playSequence: number;
  play: (id: string) => void;
  pause: (id?: string) => void;
  toggle: (id: string) => void;
  stopAll: () => void;
};

export const useAudioPlayerStore = create<AudioPlayerState>((set) => ({
  activeId: null,
  playSequence: 0,
  play: (id) =>
    set((state) => ({ activeId: id, playSequence: state.playSequence + 1 })),
  pause: (id) =>
    set((state) =>
      id === undefined || state.activeId === id ? { activeId: null } : state,
    ),
  toggle: (id) =>
    set((state) =>
      state.activeId === id
        ? { activeId: null }
        : { activeId: id, playSequence: state.playSequence + 1 },
    ),
  stopAll: () => set({ activeId: null }),
}));
