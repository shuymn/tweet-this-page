export function isComposer(url: URL) {
  return url.origin === "https://x.com" && /^\/(?:intent|compose)\/(?:post|tweet)\/?$/.test(url.pathname);
}

export function isReturnPage(url: URL) {
  return url.origin === "https://x.com" && (url.pathname === "/home" || url.pathname === "/");
}
