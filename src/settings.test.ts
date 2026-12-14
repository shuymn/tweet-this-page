import { expect, it } from "vitest";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import { defaults, parseSettings } from "./settings.ts";

it("keeps the existing settings keys and the disabled prefix text", () => {
  const stored = {
    mode: "window",
    prefix_word: "読んだ 📖  ",
    enable_prefix: false,
    enable_auto_close: true,
    theme: "dark",
    window_width: 763,
    window_height: 940,
  };
  expect(parseSettings(stored)).toEqual(stored);
});

it("uses defaults for missing fields without enabling auto-close", () => {
  expect(parseSettings({})).toEqual({
    mode: "tab",
    prefix_word: "NowBrowsing: ",
    enable_prefix: true,
    enable_auto_close: false,
    theme: "system",
    window_width: 650,
    window_height: 800,
  });
});

it("rejects malformed values independently while preserving an intentionally empty prefix", () => {
  expect(
    parseSettings({
      mode: "broken",
      prefix_word: "",
      enable_prefix: null,
      enable_auto_close: "true",
      window_width: -1,
      window_height: 60.4,
      theme: "other",
    }),
  ).toEqual({ ...defaults, prefix_word: "" });
});

it("supplies both locales for every message", () => {
  expect(Object.keys(ja).toSorted()).toEqual(Object.keys(en).toSorted());
});
