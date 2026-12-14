import { browser, type Browser } from "wxt/browser";

export const xOrigin = "https://x.com/*";
export const access = { permissions: ["scripting"], origins: [xOrigin] } satisfies Browser.permissions.Permissions;

export function hasAccess() {
  return browser.permissions.contains(access);
}
