import type { Settings } from "../settings.ts";

export type Page = { title: string; url: string };
export type Draft = { text: string; url: string };

export function getPage(tab: { url?: string | undefined; title?: string | undefined }): Page | undefined {
  if (!tab.url || !/^https?:\/\//i.test(tab.url)) return undefined;
  try {
    const parsed = new URL(tab.url);
    if (parsed.username || parsed.password) return undefined;
    return { title: tab.title ?? "", url: tab.url };
  } catch {
    return undefined;
  }
}

export function compose(page: Page, settings: Pick<Settings, "prefix_word" | "enable_prefix">): Draft {
  return {
    text: (settings.enable_prefix ? settings.prefix_word : "") + page.title,
    url: page.url,
  };
}

export function intentUrl(draft: Draft): string {
  const intent = new URL("https://x.com/intent/post");
  intent.searchParams.set("url", draft.url);
  intent.searchParams.set("text", draft.text);
  return intent.href;
}
