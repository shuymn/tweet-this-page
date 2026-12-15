import { browser } from "wxt/browser";

export type Settings = {
  mode: "tab" | "window";
  prefix_word: string;
  enable_prefix: boolean;
  enable_auto_close: boolean;
  theme: "system" | "light" | "dark";
  window_width: number;
  window_height: number;
};

export const defaults: Settings = {
  mode: "tab",
  prefix_word: "NowBrowsing: ",
  enable_prefix: true,
  enable_auto_close: false,
  theme: "system",
  window_width: 650,
  window_height: 800,
};

function size(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export function parseSettings(values: Record<string, unknown>): Settings {
  return {
    mode: values.mode === "window" ? "window" : defaults.mode,
    prefix_word: typeof values.prefix_word === "string" ? values.prefix_word : defaults.prefix_word,
    enable_prefix: typeof values.enable_prefix === "boolean" ? values.enable_prefix : defaults.enable_prefix,
    enable_auto_close: values.enable_auto_close === true,
    theme: values.theme === "light" || values.theme === "dark" ? values.theme : defaults.theme,
    window_width: size(values.window_width, defaults.window_width),
    window_height: size(values.window_height, defaults.window_height),
  };
}

export async function getSettings(): Promise<Settings> {
  return parseSettings(await browser.storage.local.get(Object.keys(defaults)));
}

export async function isAutoCloseEnabled(): Promise<boolean> {
  const { enable_auto_close } = await browser.storage.local.get("enable_auto_close");
  return enable_auto_close === true;
}

export function saveSettings(changes: Partial<Settings>): Promise<void> {
  return browser.storage.local.set(changes);
}
