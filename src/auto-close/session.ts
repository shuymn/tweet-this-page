import { browser, type Browser } from "wxt/browser";
import { isAutoCloseEnabled, saveSettings } from "../settings.ts";
import { hasAccess, xOrigin } from "./access.ts";
import { isReturnPage } from "./routes.ts";

function key(tabId: number) {
  return `composer:${tabId}`;
}

function waitForIntent(tabId: number, url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => finish(false), 20_000);

    function finish(ready: boolean) {
      clearTimeout(timeout);
      browser.tabs.onUpdated.removeListener(updated);
      browser.tabs.onRemoved.removeListener(removed);
      resolve(ready);
    }

    function check(tab: Browser.tabs.Tab) {
      if (tab.url === url) finish(true);
      else if (tab.url && tab.url !== "about:blank") finish(false);
    }

    function updated(id: number, _changes: Browser.tabs.OnUpdatedInfo, tab: Browser.tabs.Tab) {
      if (id === tabId) check(tab);
    }

    function removed(id: number) {
      if (id === tabId) finish(false);
    }

    browser.tabs.onUpdated.addListener(updated);
    browser.tabs.onRemoved.addListener(removed);
    void browser.tabs.get(tabId).then(check, () => finish(false));
  });
}

export async function watchComposer(tabId: number, url: string) {
  if (!(await hasAccess()) || !(await waitForIntent(tabId, url))) return;

  const [page] = await browser.scripting.executeScript({
    target: { tabId },
    injectImmediately: true,
    func: () => location.href,
  });
  if (page?.result !== url || !(await isAutoCloseEnabled())) return;

  await browser.storage.session.set({ [key(tabId)]: page.documentId });
  try {
    await browser.scripting.executeScript({
      target: { tabId, documentIds: [page.documentId] },
      injectImmediately: true,
      files: ["/watch.js"],
    });
  } catch (error) {
    await browser.storage.session.remove(key(tabId));
    throw error;
  }
}

async function finishSession(sender: Browser.runtime.MessageSender, posted: boolean) {
  const { tab, frameId, documentId, id, url } = sender;
  if (id !== browser.runtime.id || frameId !== 0 || tab?.id === undefined || !documentId) return;
  const tabId = tab.id;
  const session = key(tabId);
  if ((await browser.storage.session.get(session))[session] !== documentId) return;
  await browser.storage.session.remove(session);
  if (!posted || !url || new URL(url).origin !== "https://x.com") return;
  if (!(await isAutoCloseEnabled()) || !(await hasAccess())) return;

  const [current] = await browser.scripting.executeScript({
    target: { tabId, documentIds: [documentId] },
    func: () => location.href,
  });
  // In Chrome, sender.url may still refer to the page before X called history.pushState().
  if (!current?.result || (current.result !== url && !isReturnPage(new URL(current.result)))) return;
  const live = await browser.tabs.get(tabId);
  if (live.url === current.result && !live.pendingUrl) await browser.tabs.remove(tabId);
}

export function registerAutoClose() {
  browser.runtime.onMessage.addListener((message: unknown, sender, reply) => {
    if (message !== "posted" && message !== "stopped") return false;
    void finishSession(sender, message === "posted").then(
      () => reply(true),
      () => {
        console.warn("Could not finish watching the X composer");
        reply(false);
      },
    );
    return true;
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void browser.storage.session.remove(key(tabId));
  });

  browser.permissions.onRemoved.addListener((removed) => {
    if (removed.permissions?.includes("scripting") || removed.origins?.includes(xOrigin)) {
      void saveSettings({ enable_auto_close: false });
    }
  });
}
