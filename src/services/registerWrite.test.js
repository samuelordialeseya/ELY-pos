import { afterEach, expect, it, vi } from "vitest";
import { waitForRegisterWrite } from "./registerWrite";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("returns a prompt error to checkout without presenting a queued sale", async () => {
  const queued = vi.fn();
  await expect(waitForRegisterWrite(Promise.reject(new Error("denied")), queued)).rejects.toThrow("denied");
  expect(queued).not.toHaveBeenCalled();
});

it("keeps one original commit when the network stops responding", async () => {
  vi.useFakeTimers();
  let finish;
  const commit = new Promise((resolve) => { finish = resolve; });
  const queued = vi.fn();
  const result = waitForRegisterWrite(commit, queued);
  await vi.advanceTimersByTimeAsync(10000);
  await result;
  expect(queued).toHaveBeenCalledExactlyOnceWith(commit);
  finish();
  await commit;
  expect(queued).toHaveBeenCalledTimes(1);
});

it("handles a disconnect during a write and removes the listener", async () => {
  const events = new EventTarget();
  vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
  const remove = vi.fn(events.removeEventListener.bind(events));
  vi.stubGlobal("removeEventListener", remove);
  const queued = vi.fn();
  const commit = new Promise(() => {});
  const result = waitForRegisterWrite(commit, queued);
  events.dispatchEvent(new Event("offline"));
  await result;
  expect(queued).toHaveBeenCalledExactlyOnceWith(commit);
  expect(remove).toHaveBeenCalledOnce();
});
