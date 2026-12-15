import { describe, expect, it } from "vitest";
import { defaults } from "../settings.ts";
import { compose, getPage, intentUrl } from "./compose.ts";
import { center } from "./open.ts";

describe("page sharing", () => {
  const page = {
    title: "新着 🎉 | R&D + 100% #1",
    url: "https://example.org/読み物?q=a%20b&values=c+d&utm_source=ref#part-2",
  };

  it("round-trips raw titles, punctuation, and the full URL as separate parameters", () => {
    expect(getPage(page)).toEqual(page);
    const draft = compose(page, { enable_prefix: true, prefix_word: "読んだ：  " });
    expect(draft.text).toBe("読んだ：  " + page.title);
    const intent = new URL(intentUrl(draft));
    expect(intent.origin + intent.pathname).toBe("https://x.com/intent/post");
    expect([...intent.searchParams]).toEqual([
      ["url", page.url],
      ["text", draft.text],
    ]);
    expect(intent.hash).toBe("");
  });

  it("uses the same text for the preview and the composer when the prefix is empty or disabled", () => {
    expect(compose(page, { ...defaults, enable_prefix: false }).text).toBe(page.title);
    expect(compose(page, { ...defaults, prefix_word: "" }).text).toBe(page.title);
  });

  it("allows an untitled HTTP page", () => {
    const url = "http://example.org/";
    expect(getPage({ url })).toEqual({ title: "", url });
    expect(compose({ title: "", url }, defaults)).toEqual({ text: "NowBrowsing: ", url });
  });

  it.each([
    undefined,
    "",
    "chrome://version",
    "file:///local",
    "javascript:alert(1)",
    "https://",
    "https://a:b@example.org/",
  ])("rejects %s", (url) => {
    expect(getPage({ url })).toBeUndefined();
  });
});

describe("popup positioning", () => {
  it("centers relative to the originating window, including on a secondary display", () => {
    expect(center({ left: -1920, top: 15, width: 1441, height: 1000 }, 650, 800)).toEqual({ left: -1524, top: 115 });
  });

  it("lets Chrome position the composer if the bounds are unavailable", () => {
    expect(center({ width: 1200, height: 900 }, 650, 800)).toEqual({});
  });
});
