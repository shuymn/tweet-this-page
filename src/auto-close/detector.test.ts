import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { observeComposer } from "./detector.ts";

const intent = "https://x.com/intent/post?url=https%3A%2F%2Fexample.org";
const finish = vi.fn<(posted: boolean) => void>();
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("location", new URL(intent));
  document.body.innerHTML = '<button data-testid="tweetButton">Post</button>';
  finish.mockClear();
  stop = observeComposer(finish);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function submit() {
  const event = new MouseEvent("click", { bubbles: true });
  Object.defineProperty(event, "isTrusted", { value: true });
  document.querySelector("button")?.dispatchEvent(event);
}

const confirmation = '<div data-testid="toast">Your post was sent.</div>';

async function notify(html = confirmation) {
  document.body.insertAdjacentHTML("beforeend", html);
  await vi.advanceTimersByTimeAsync(10);
}

it("keeps the draft open when success and failure arrive together", async () => {
  submit();
  await notify(confirmation + '<div data-testid="toast">Your post was not sent.</div>');
  expect(finish).not.toHaveBeenCalled();
});

it("requires another submission after an error alert", async () => {
  submit();
  await notify('<div role="alert">Try again later.</div>');
  await notify();
  expect(finish).not.toHaveBeenCalled();
  submit();
  await notify();
  expect(finish).toHaveBeenCalledExactlyOnceWith(true);
});

it("ignores rerendered content inside an existing notice", async () => {
  await notify();
  submit();
  const toast = document.querySelector('[data-testid="toast"]');
  if (!toast) throw new Error("Missing toast");
  toast.innerHTML = '<span role="alert">Your post was sent.</span>';
  await vi.advanceTimersByTimeAsync(10);
  expect(finish).not.toHaveBeenCalled();
});

it("ignores synthetic clicks even if a success notice appears", async () => {
  document.querySelector("button")?.click();
  await notify();
  expect(finish).not.toHaveBeenCalled();
});

it("limits the confirmation window but not the time spent writing", async () => {
  await vi.advanceTimersByTimeAsync(60_000);
  submit();
  await vi.advanceTimersByTimeAsync(15_001);
  await notify();
  expect(finish).not.toHaveBeenCalled();
  submit();
  await notify();
  expect(finish).toHaveBeenCalledExactlyOnceWith(true);
});

it("abandons the share when the original document leaves", async () => {
  submit();
  window.dispatchEvent(new Event("pagehide"));
  await notify();
  expect(finish).toHaveBeenCalledExactlyOnceWith(false);
});

it("never watches an unrelated X page", async () => {
  stop();
  finish.mockClear();
  vi.stubGlobal("location", new URL("https://x.com/home"));
  stop = observeComposer(finish);
  submit();
  await notify();
  expect(finish).toHaveBeenCalledExactlyOnceWith(false);
});
