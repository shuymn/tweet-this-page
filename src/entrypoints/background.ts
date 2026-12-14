import { i18n } from "#i18n";
import { browser, type Browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { registerAutoClose, watchComposer } from "../auto-close/session.ts";
import { getSettings } from "../settings.ts";
import { compose, getPage, intentUrl } from "../share/compose.ts";
import { openComposer } from "../share/open.ts";

const menuId = "tweet-this-page";

async function share(tab: Browser.tabs.Tab, previewUrl?: string) {
  const page = getPage(tab);
  if (!page || (previewUrl !== undefined && (page.url !== previewUrl || !tab.active))) return false;

  const settings = await getSettings();
  const url = intentUrl(compose(page, settings));
  const tabId = await openComposer(url, tab.windowId, settings);

  if (settings.enable_auto_close && tabId !== undefined) {
    void watchComposer(tabId, url).catch(() => console.warn("Could not watch the X composer"));
  }
  return true;
}

function reportError() {
  console.error("Could not open the X composer");
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.removeAll(() => {
      browser.contextMenus.create({
        id: menuId,
        title: i18n.t("sharePage"),
        contexts: ["page"],
        documentUrlPatterns: ["http://*/*", "https://*/*"],
      });
    });
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === menuId && tab) void share(tab).catch(reportError);
  });

  browser.commands.onCommand.addListener((command, tab) => {
    if (command === "share-page" && tab) void share(tab).catch(reportError);
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, reply) => {
    if (
      sender.url !== browser.runtime.getURL("/popup.html") ||
      !message ||
      typeof message !== "object" ||
      !("tabId" in message) ||
      typeof message.tabId !== "number" ||
      !("url" in message) ||
      typeof message.url !== "string"
    )
      return false;
    const { tabId, url } = message;
    void browser.tabs
      .get(tabId)
      .then((tab) => share(tab, url))
      .then(reply, () => reply(false));
    return true;
  });

  registerAutoClose();
});
