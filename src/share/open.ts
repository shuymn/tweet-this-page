import { browser, type Browser } from "wxt/browser";
import type { Settings } from "../settings.ts";

type Bounds = Pick<Browser.windows.Window, "left" | "top" | "width" | "height">;

export function center(parent: Bounds, width: number, height: number) {
  if (parent.left == null || parent.top == null || parent.width == null || parent.height == null) return {};
  return {
    left: Math.round(parent.left + (parent.width - width) / 2),
    top: Math.round(parent.top + (parent.height - height) / 2),
  };
}

export async function openComposer(url: string, windowId: number, settings: Settings) {
  if (settings.mode === "tab") {
    return (await browser.tabs.create({ windowId, url })).id;
  }

  const { window_width: width, window_height: height } = settings;
  const parent = await browser.windows.get(windowId);
  const popup = await browser.windows.create({
    url,
    type: "popup",
    focused: true,
    width,
    height,
    ...center(parent, width, height),
  });
  return popup?.tabs?.[0]?.id;
}
