# Tweet This Page ![CI](https://github.com/shuymn/tweet-this-page/workflows/CI/badge.svg)

Share the current page's title and URL on X, then get back to reading. You review and send the post on X.

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/tweet-this-page/ebddcjemiggiaedelggijfknajbchfah) · [Report a problem](https://github.com/shuymn/tweet-this-page/issues)

## Share a page

- Right-click an HTTP or HTTPS page and choose **Share this page on X**.
- Or open the toolbar popup to preview the text and choose **Open composer on X**.
- To share from the keyboard, assign a shortcut at `chrome://extensions/shortcuts`.

The popup lets you choose a new tab or a separate window, edit or disable the prefix, and change the appearance. The default prefix is `NowBrowsing: ` with a trailing space. Disabling it preserves your text.

Opening the composer sends the title, enabled prefix, and full URL to X, including query parameters and fragments. Opening the preview alone keeps that information in your browser. The extension does not keep a sharing history.

## Close after posting

Turn on **Close after posting** and allow access to `x.com`. If you already had the setting enabled before updating, open the popup and select **Allow** if prompted.

Only the composer opened for that share is eligible to close. After you use the post button, Command+Enter, or Ctrl+Enter, the extension waits up to 15 seconds for a new English or Japanese confirmation from X. You can take as long as you like to write the post before sending it.

A click or a URL change alone never closes a tab. If posting fails, X changes its confirmation, or the extension cannot tell what happened, the tab stays open. Check X before retrying. Turning off the setting stops watching open drafts without reloading them.

## Permissions

| Permission                                   | Purpose                                                                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `contextMenus`                               | Add the page sharing command.                                                                                                |
| `activeTab`                                  | Read the selected page's title and URL when you invoke the extension.                                                        |
| `storage`                                    | Keep settings locally and remember which tab and document belong to each active share for the browser session.               |
| `scripting` and `https://x.com/*` (optional) | Watch for the confirmation in the specific composer this extension opened. Sharing works without granting these permissions. |

## Install from a ZIP

1. Download the Chrome ZIP from [Releases](https://github.com/shuymn/tweet-this-page/releases) and unzip it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Select **Load unpacked** and choose the folder containing `manifest.json`.

## Development

Use the Node.js version in `.node-version` and the pnpm version in `package.json`. Run `pnpm install --frozen-lockfile` and `pnpm dev` for development. Run `pnpm build` to load `dist/chrome-mv3` in Chrome or `pnpm zip` to package it.

```sh
pnpm run fmt
pnpm run lint
pnpm run typecheck
pnpm test
pnpm build
pnpm exec playwright install --no-shell chromium
pnpm run test:browser
```

The browser tests use isolated Chromium profiles and a local HTTPS fixture. They require OpenSSL. The popup test loads the built manifest as shipped. Tests that watch a composer pre-grant the two optional permissions in a temporary copy. They exercise the extension against simulated X notifications without signing in or posting.

## License

[MIT](LICENSE) © shuymn
