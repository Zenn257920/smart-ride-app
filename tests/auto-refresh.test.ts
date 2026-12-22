// @vitest-environment jsdom
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  REQUEST_LIST_FALLBACK_MS,
  useAutoRefresh,
} from "../src/features/notifications/use-auto-refresh";

const listeners = vi.hoisted(() => new Set<() => void>());
vi.mock("../src/features/notifications/push-client", () => ({
  onForegroundPush(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
}));

let root: Root;
let hidden: boolean;
let online: boolean;
let manual: () => Promise<number | undefined>;
const push = () => listeners.forEach((listener) => listener());
const load = vi.fn<(reason: string) => Promise<number>>();

function View({ interval }: { interval?: number }) {
  manual = useAutoRefresh((reason) => load(reason), interval);
  return null;
}

async function render(interval?: number) {
  await act(async () => root.render(createElement(StrictMode, null, createElement(View, { interval }))));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  load.mockReset().mockResolvedValue(42);
  hidden = false;
  online = true;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  root = createRoot(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => root.unmount());
  expect(listeners.size).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("one initial read, no five-second loop, and a fresh countdown after push", async () => {
  await render(REQUEST_LIST_FALLBACK_MS);
  await vi.advanceTimersByTimeAsync(50_000);
  await render(REQUEST_LIST_FALLBACK_MS);
  expect(load.mock.calls).toEqual([["initial"]]);
  push();
  await vi.advanceTimersByTimeAsync(59_999);
  expect(load.mock.calls).toEqual([["initial"], ["push"]]);
  await vi.advanceTimersByTimeAsync(1);
  expect(load).toHaveBeenLastCalledWith("fallback");
});

test("hidden and offline tabs wait for visibility and connectivity, even for live updates", async () => {
  await render(10_000);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(load).toHaveBeenCalledTimes(2);
  hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  push();
  await vi.advanceTimersByTimeAsync(90_000);
  expect(load).toHaveBeenCalledTimes(2);
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenLastCalledWith("resume");
  online = false;
  window.dispatchEvent(new Event("offline"));
  await vi.advanceTimersByTimeAsync(90_000);
  expect(load).toHaveBeenCalledTimes(3);
  online = true;
  window.dispatchEvent(new Event("online"));
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenCalledTimes(4);
});

test("slow loads serialize push bursts and a mutation into one fresh read", async () => {
  let finish!: (value: number) => void;
  load.mockImplementationOnce(() => new Promise<number>((resolve) => {
    finish = resolve;
  }));
  await render(REQUEST_LIST_FALLBACK_MS);
  push();
  const afterAction = manual();
  push();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(load).toHaveBeenCalledTimes(1);
  finish(1);
  expect(await afterAction).toBe(42);
  expect(load.mock.calls).toEqual([["initial"], ["manual"]]);
});

test("event-only pages do not poll while idle", async () => {
  await render();
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(load).toHaveBeenCalledTimes(1);
  push();
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenLastCalledWith("push");
});

test("the bell and page share one Firebase handler and unsubscribe independently", async () => {
  await render();
  const bell = vi.fn();
  function Bell() {
    useAutoRefresh(async (reason) => {
      if (reason === "push") bell();
    });
    return null;
  }
  const secondRoot = createRoot(document.createElement("div"));
  await act(async () => secondRoot.render(createElement(Bell)));
  expect(listeners.size).toBe(1);
  push();
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenLastCalledWith("push");
  expect(bell).toHaveBeenCalledTimes(1);
  await act(async () => secondRoot.unmount());
  push();
  await vi.advanceTimersByTimeAsync(0);
  expect(load).toHaveBeenCalledTimes(3);
  expect(bell).toHaveBeenCalledTimes(1);
});
