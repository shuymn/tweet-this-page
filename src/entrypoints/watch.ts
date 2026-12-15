import { browser, type Browser } from "wxt/browser";
import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { observeComposer } from "../auto-close/detector.ts";
import { isAutoCloseEnabled } from "../settings.ts";

export default defineUnlistedScript(() => {
  function settingsChanged(changes: Record<string, Browser.storage.StorageChange>, area: string) {
    if (area === "local" && changes.enable_auto_close && changes.enable_auto_close.newValue !== true) stop();
  }

  browser.storage.onChanged.addListener(settingsChanged);
  const stop = observeComposer((posted) => {
    browser.storage.onChanged.removeListener(settingsChanged);
    void browser.runtime
      .sendMessage(posted ? "posted" : "stopped")
      .catch(() => console.warn("Could not notify Tweet This Page"));
  });
  void isAutoCloseEnabled().then((enabled) => {
    if (!enabled) stop();
  }, stop);
});
