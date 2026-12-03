import { beforeEach, describe, expect, it } from "vitest";
import { useAudioPlayerStore } from "./audio-player";

describe("useAudioPlayerStore", () => {
  beforeEach(() => {
    useAudioPlayerStore.getState().stopAll();
  });

  it("allows only one audio track to be active at a time", () => {
    const store = useAudioPlayerStore;

    store.getState().play("card-post:1");
    expect(store.getState().activeId).toBe("card-post:1");

    store.getState().play("card-post:2");
    expect(store.getState().activeId).toBe("card-post:2");
  });

  it("pauses only the matching track id and supports toggle and stopAll", () => {
    const store = useAudioPlayerStore;

    store.getState().play("card-post:1");
    store.getState().pause("card-post:2");
    expect(store.getState().activeId).toBe("card-post:1");

    store.getState().pause("card-post:1");
    expect(store.getState().activeId).toBeNull();

    store.getState().toggle("story-review:1");
    expect(store.getState().activeId).toBe("story-review:1");

    store.getState().toggle("story-review:1");
    expect(store.getState().activeId).toBeNull();

    store.getState().play("story-review:2");
    store.getState().stopAll();
    expect(store.getState().activeId).toBeNull();
  });

  it("increments playSequence only when playback starts", () => {
    const store = useAudioPlayerStore;
    const initial = store.getState().playSequence;

    store.getState().play("card-post:1");
    expect(store.getState().playSequence).toBe(initial + 1);

    store.getState().pause("card-post:1");
    expect(store.getState().playSequence).toBe(initial + 1);

    store.getState().toggle("card-post:2");
    expect(store.getState().playSequence).toBe(initial + 2);

    store.getState().toggle("card-post:2");
    expect(store.getState().playSequence).toBe(initial + 2);

    store.getState().stopAll();
    expect(store.getState().playSequence).toBe(initial + 2);
  });
});
