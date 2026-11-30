import { beforeEach, describe, expect, it } from "vitest";

import {
  enqueueTransmission,
  loadOutbox,
  removeTransmission,
  saveOutbox,
} from "./terminal-offline";

const USER = "user-1";

describe("relay outbox", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("starts empty", () => {
    expect(loadOutbox(USER)).toEqual([]);
  });

  it("enqueues and reloads transmissions in order", () => {
    enqueueTransmission(USER, {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "first",
    });
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: "u2",
      targetName: "Marco",
      content: "second",
    });
    const queue = loadOutbox(USER);
    expect(queue).toHaveLength(2);
    expect(queue[0].content).toBe("first");
    expect(queue[1].content).toBe("second");
    expect(queue[0].id).toBeTruthy();
    expect(queue[0].queuedAt).toBeGreaterThan(0);
  });

  it("removes a flushed transmission and clears storage when empty", () => {
    const queue = enqueueTransmission(USER, {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "hello",
    });
    const after = removeTransmission(USER, queue[0].id);
    expect(after).toEqual([]);
    expect(window.localStorage.getItem("antidosis-relay-outbox:" + USER)).toBeNull();
  });

  it("keeps queues separate per member", () => {
    enqueueTransmission("user-a", {
      kind: "channel",
      targetId: "ch1",
      targetName: "general",
      content: "a's message",
    });
    expect(loadOutbox("user-b")).toEqual([]);
    expect(loadOutbox("user-a")).toHaveLength(1);
  });

  it("caps the queue at 50 transmissions", () => {
    for (let i = 0; i < 60; i++) {
      enqueueTransmission(USER, {
        kind: "channel",
        targetId: "ch1",
        targetName: "general",
        content: `msg ${i}`,
      });
    }
    const queue = loadOutbox(USER);
    expect(queue).toHaveLength(50);
    expect(queue[0].content).toBe("msg 10");
    expect(queue[49].content).toBe("msg 59");
  });

  it("survives corrupted storage", () => {
    window.localStorage.setItem("antidosis-relay-outbox:" + USER, "not json{");
    expect(loadOutbox(USER)).toEqual([]);
    window.localStorage.setItem("antidosis-relay-outbox:" + USER, JSON.stringify({ nope: 1 }));
    expect(loadOutbox(USER)).toEqual([]);
    window.localStorage.setItem(
      "antidosis-relay-outbox:" + USER,
      JSON.stringify([{ bad: "shape" }, null])
    );
    expect(loadOutbox(USER)).toEqual([]);
  });

  it("saveOutbox with an empty queue removes the key", () => {
    enqueueTransmission(USER, {
      kind: "dm",
      targetId: "u2",
      targetName: "Marco",
      content: "hi",
    });
    saveOutbox(USER, []);
    expect(window.localStorage.getItem("antidosis-relay-outbox:" + USER)).toBeNull();
  });
});
