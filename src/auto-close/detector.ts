import { isComposer, isReturnPage } from "./routes.ts";

const toastSelector = '[data-testid="toast"], [role="alert"]';
const postButton = '[data-testid="tweetButton"], [data-testid="tweetButtonInline"]';
const editor = '[data-testid^="tweetTextarea_"]';
const confirmationEn = /^Your (?:post|tweet) was sent[.!]?\s*(?:View(?: post)?)?$/i;
const confirmationJa = /^(?:ポスト|ツイート)を送信しました。?\s*(?:(?:ポストを)?(?:表示|見る))?$/;

export function observeComposer(finish: (posted: boolean) => void) {
  const startUrl = location.href;
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  let pending: number | undefined;
  let existing: Element[] = [];
  const observer = new MutationObserver(checkToasts);

  function disarm() {
    if (pending === undefined) return;
    observer.disconnect();
    window.clearTimeout(pending);
    pending = undefined;
    existing = [];
  }

  function stop(posted = false) {
    if (events.signal.aborted) return;
    events.abort();
    disarm();
    finish(posted);
  }

  function navigated() {
    if (location.href === startUrl) return;
    if (pending !== undefined && isReturnPage(new URL(location.href))) return;
    stop();
  }

  function cancelAttempt() {
    disarm();
    navigated();
  }

  function checkToasts() {
    navigated();
    if (pending === undefined) return;
    let confirmed = false;
    for (const toast of document.querySelectorAll(toastSelector)) {
      if (existing.some((node) => node.contains(toast))) continue;
      if (toast.closest('[hidden], [aria-hidden="true"], article, [contenteditable]')) continue;
      const text = toast.textContent?.trim();
      if (!text) continue;
      if (!confirmationEn.test(text) && !confirmationJa.test(text)) return cancelAttempt();
      confirmed = true;
    }
    if (confirmed) stop(true);
  }

  function submitted() {
    if (location.href !== startUrl) return stop();
    disarm();
    existing = Array.from(document.querySelectorAll(toastSelector));
    pending = window.setTimeout(cancelAttempt, 15_000);
    observer.observe(document, { childList: true, subtree: true, characterData: true });
  }

  if (!isComposer(new URL(startUrl))) stop();
  window.addEventListener("pagehide", () => stop(), options);
  window.addEventListener("popstate", navigated, options);
  window.navigation?.addEventListener("currententrychange", navigated, options);

  document.addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted || !(event.target instanceof Element)) return;
      const button = event.target.closest(postButton);
      if (button && !button.matches('[disabled], [aria-disabled="true"]')) submitted();
      else cancelAttempt();
    },
    options,
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (!event.isTrusted || event.isComposing || event.repeat) return;
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && document.activeElement?.closest(editor)) {
        submitted();
      } else if (event.key === "Escape" || document.activeElement?.closest(editor)) {
        cancelAttempt();
      }
    },
    options,
  );
  document.addEventListener(
    "input",
    (event) => {
      if (event.isTrusted) cancelAttempt();
    },
    options,
  );

  return () => stop();
}
