import { chromium, expect, test, type BrowserContext, type Worker, type Page } from "@playwright/test";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { cp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateKeyPairSync, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:https";
import { once } from "node:events";

declare const chrome: typeof import("wxt/browser").browser;

const dist = resolve("dist/chrome-mv3");
const source = "https://x.com/example/status/123?a=1&b=two#part";
const title = "朝の散歩 & Coffee";
const composer = `<!doctype html>
  <meta charset="utf-8">
  <textarea data-testid="tweetTextarea_0"></textarea>
  <button data-testid="tweetButton"><span>Post</span></button>`;

function certificate(key: string | Buffer) {
  using folder = mkdtempDisposableSync(join(tmpdir(), "tweet-this-page-"));
  const path = join(folder.path, "key.pem");
  writeFileSync(path, key, { mode: 0o600 });
  return execFileSync("openssl", ["req", "-x509", "-new", "-days", "1", "-subj", "/CN=localhost", "-key", path]);
}

const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const key = pair.privateKey.export({ format: "pem", type: "pkcs8" });
const cert = certificate(key);
const fingerprint = createHash("sha256")
  .update(pair.publicKey.export({ type: "spki", format: "der" }))
  .digest("base64");
const site = createServer({ key, cert }, (req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(req.url?.startsWith("/intent/post?") ? composer : `<title>${title}</title>`);
});

test.beforeAll(async () => {
  site.listen(0, "127.0.0.1");
  await once(site, "listening");
});

test.afterAll(() => {
  site.close();
});

async function pregrantedExtension() {
  const folder = test.info().outputPath("pregranted");
  await cp(dist, folder, { recursive: true });
  const file = join(folder, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  expect(manifest.permissions).toEqual(["contextMenus", "activeTab", "storage"]);
  expect(manifest.optional_permissions).toEqual(["scripting"]);
  expect(manifest.optional_host_permissions).toEqual(["https://x.com/*"]);
  expect(manifest.content_scripts).toBeUndefined();
  expect(manifest.host_permissions).toBeUndefined();
  manifest.permissions.push(...manifest.optional_permissions);
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_permissions;
  delete manifest.optional_host_permissions;
  await writeFile(file, JSON.stringify(manifest));
  return folder;
}

async function runExtension(
  folder: string,
  check: (context: BrowserContext, worker: Worker, original: Page) => Promise<void>,
) {
  const address = site.address();
  if (!address || typeof address === "string") throw new Error("Test site unavailable");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--no-proxy-server",
      `--host-resolver-rules=MAP x.com 127.0.0.1:${address.port},MAP * ~NOTFOUND`,
      `--ignore-certificate-errors-spki-list=${fingerprint}`,
      `--disable-extensions-except=${folder}`,
      `--load-extension=${folder}`,
    ],
  });
  const errors: Error[] = [];
  context.on("weberror", (e) => errors.push(e.error()));
  context.on("console", (msg) => {
    if (msg.type() === "error") errors.push(new Error(msg.text()));
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(source);
    await check(context, worker, page);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
}

async function openPopup(context: BrowserContext, worker: Worker) {
  const opened = context.waitForEvent("page");
  await worker.evaluate(() => chrome.tabs.create({ active: false, url: chrome.runtime.getURL("/popup.html") }));
  const popup = await opened;
  await expect(popup.locator("#settings")).toBeEnabled();
  return popup;
}

function sessions(worker: Worker) {
  return worker.evaluate(async () => Object.keys(await chrome.storage.session.get()));
}

test("popup reads existing settings and saves only changed fields", async () => {
  await runExtension(dist, async (context, worker) => {
    await worker.evaluate(() =>
      chrome.storage.local.set({
        mode: "window",
        prefix_word: "リンク ✨ ",
        enable_prefix: true,
        enable_auto_close: true,
        theme: "light",
      }),
    );
    const popup = await openPopup(context, worker);
    const labels = await popup.locator("[data-msg]").allTextContents();
    expect(labels).not.toContain("");
    await expect(popup.locator("#prefix")).toHaveValue("リンク ✨ ");
    await expect(popup.locator("#access")).toBeVisible();
    await expect(popup.locator("#auto-close")).toBeChecked();
    await expect(popup.locator("#share")).toBeDisabled();
    await popup.locator("#prefix").fill("Read ");
    await expect
      .poll(() => worker.evaluate(() => chrome.storage.local.get()))
      .toEqual({
        mode: "window",
        prefix_word: "Read ",
        enable_prefix: true,
        enable_auto_close: true,
        theme: "light",
      });
  });
});

test("a failed save cannot roll back a newer prefix edit", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const popup = await openPopup(context, worker);
    await popup.locator("#prefix").evaluate((input: HTMLInputElement) => {
      const save = chrome.storage.local.set.bind(chrome.storage.local);
      chrome.storage.local.set = () => {
        chrome.storage.local.set = save;
        return Promise.reject(new Error("Storage unavailable"));
      };
      for (const value of ["R", "Read "]) {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await expect
      .poll(() => worker.evaluate(() => chrome.storage.local.get("prefix_word")))
      .toEqual({ prefix_word: "Read " });
    await expect(popup.locator("#prefix")).toHaveValue("Read ");
    await expect(popup.locator("#text")).toHaveText(`Read ${title}`);
  });
});

async function startShare(context: BrowserContext, worker: Worker, mode: "tab" | "window" = "tab", autoClose = true) {
  const existing = (await sessions(worker)).length;
  await worker.evaluate(
    ({ openMode, enabled }) => chrome.storage.local.set({ mode: openMode, enable_auto_close: enabled }),
    { openMode: mode, enabled: autoClose },
  );
  const popup = await openPopup(context, worker);
  await expect(popup.locator("#url")).toHaveText(source);
  await expect(popup.locator("#text")).toHaveText(`NowBrowsing: ${title}`);
  await expect(popup.locator("#access")).toBeHidden();
  await popup.locator("body").screenshot({ path: test.info().outputPath(`${mode}.png`) });
  const opened = context.waitForEvent("page", { timeout: 5000 });
  await popup.locator("#share").click();
  const target = await opened;
  await target.waitForURL((url) => url.pathname === "/intent/post", { timeout: 3000 });
  await expect(target.locator("textarea")).toBeVisible();
  if (autoClose) await expect.poll(() => sessions(worker)).toHaveLength(existing + 1);
  const { searchParams } = new URL(target.url());
  expect(searchParams.get("text")).toBe(`NowBrowsing: ${title}`);
  expect(searchParams.get("url")).toBe(source);
  const windows = await worker.evaluate(async () => (await chrome.windows.getAll()).map((w) => w.type));
  expect(windows).toHaveLength(mode === "window" ? 2 : 1);
  if (mode === "window") expect(windows).toContain("popup");
  return target;
}

async function toast(page: Page, message: string) {
  await page.evaluate((text) => {
    const notice = document.createElement("div");
    notice.dataset.testid = "toast";
    notice.textContent = text;
    document.body.append(notice);
  }, message);
}

for (const mode of ["tab", "window"] as const) {
  test(`${mode} closes after a new success notice in the owned composer`, async () => {
    await runExtension(await pregrantedExtension(), async (context, worker) => {
      const target = await startShare(context, worker, mode);
      const manual = await context.newPage();
      await manual.goto(target.url());
      await manual.locator("button span").click();
      await toast(manual, "Your post was sent. View");
      if (mode === "tab") await target.locator("button span").click();
      else await target.locator("textarea").press("Meta+Enter");
      await target.evaluate(() => history.pushState({}, "", "/home"));
      expect(await sessions(worker)).toHaveLength(1);
      expect(target.isClosed()).toBe(false);
      const closed = target.waitForEvent("close", { timeout: 5000 });
      await target.evaluate(() =>
        document.body.insertAdjacentHTML(
          "beforeend",
          '<div data-testid="toast">ポストを送信しました。<a href="/user/status/42">表示</a></div>',
        ),
      );
      await closed;
      expect(manual.isClosed()).toBe(false);
      expect(await sessions(worker)).toEqual([]);
    });
  });
}

test("a failed or cancelled attempt leaves the draft intact and a retry can succeed", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const target = await startShare(context, worker);
    const input = target.locator("textarea");
    await input.fill("draft");
    await toast(target, "Your post was sent.");
    await target.locator("button").click();
    await toast(target, "Your post was not sent. Retry");
    await toast(target, "Your post was sent.");
    await expect(input).toHaveValue("draft");
    await target.locator("button").click();
    await target.keyboard.press("Escape");
    await toast(target, "Your post was sent.");
    await expect(input).toHaveValue("draft");
    await input.press("Control+Enter");
    const closed = target.waitForEvent("close", { timeout: 5000 });
    await toast(target, "Your post was sent. View");
    await closed;
    expect(await sessions(worker)).toEqual([]);
  });
});

test("leaving the composer ends the session even when a submission is pending", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const target = await startShare(context, worker);
    await target.locator("button").click();
    await target.evaluate(() => history.pushState({}, "", "/explore"));
    await expect.poll(() => sessions(worker)).toEqual([]);
    await toast(target, "Your post was sent.");
    expect(target.isClosed()).toBe(false);
  });
});

test("disabling auto-close does not reload an open draft or re-arm it later", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const target = await startShare(context, worker);
    await target.locator("textarea").fill("keep this text");
    await worker.evaluate(() => chrome.storage.local.set({ enable_auto_close: false }));
    await expect.poll(() => sessions(worker)).toEqual([]);
    await worker.evaluate(() => chrome.storage.local.set({ enable_auto_close: true }));
    await target.locator("button").click();
    await toast(target, "Your post was sent.");
    await expect(target.locator("textarea")).toHaveValue("keep this text");
    expect(await sessions(worker)).toEqual([]);
  });
});

test("sharing with auto-close off never watches the composer", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const target = await startShare(context, worker, "tab", false);
    await target.locator("button").click();
    await toast(target, "Your post was sent.");
    expect(await sessions(worker)).toEqual([]);
    expect(target.isClosed()).toBe(false);
  });
});

test("the right composer closes after worker termination with two shares in progress", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker, original) => {
    const first = await startShare(context, worker);
    await original.bringToFront();
    const second = await startShare(context, worker);
    await second.locator("textarea").fill("keep me");
    const previous = await worker.evaluate(() => performance.timeOrigin);
    const session = await context.newCDPSession(original);
    const { targetInfos } = await session.send("Target.getTargets");
    const background = targetInfos.find((target) => target.type === "service_worker" && target.url === worker.url());
    if (!background) throw new Error("Extension worker not found");
    await session.send("Target.closeTarget", { targetId: background.targetId });
    await expect
      .poll(async () =>
        (await session.send("Target.getTargets")).targetInfos.some((target) => target.targetId === background.targetId),
      )
      .toBe(false);
    await session.detach();

    await first.locator("button").click();
    const closed = first.waitForEvent("close", { timeout: 5000 });
    await toast(first, "Your post was sent.");
    await closed;
    await expect(second.locator("textarea")).toHaveValue("keep me");
    const restarted = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    expect(await restarted.evaluate(() => performance.timeOrigin)).toBeGreaterThan(previous);
    expect(await sessions(restarted)).toHaveLength(1);
    await second.close();
    await expect.poll(() => sessions(restarted)).toEqual([]);
  });
});

test("preview stays local, follows prefix edits, and refuses to share a different page", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker, original) => {
    const requests: string[] = [];
    context.on("request", (request) => {
      if (new URL(request.url()).pathname === "/intent/post") requests.push(request.url());
    });
    const popup = await openPopup(context, worker);
    await popup.locator("#theme").selectOption("dark");
    await popup.locator("#prefix").fill("読みたい  ");
    await expect(popup.locator("#text")).toHaveJSProperty("textContent", `読みたい  ${title}`);
    await popup.locator("#prefix-enabled").uncheck();
    await expect(popup.locator("#text")).toHaveText(title);
    await popup.locator("#prefix-enabled").check();
    await expect(popup.locator("#prefix")).toHaveValue("読みたい  ");
    await popup.locator("body").screenshot({ path: test.info().outputPath("dark.png") });
    await original.evaluate(() => history.pushState({}, "", "/other"));
    await popup.locator("#share").click();
    await expect(popup.locator("#error")).toBeVisible();
    expect(requests).toEqual([]);
    expect(context.pages()).toHaveLength(2);
    expect(await sessions(worker)).toEqual([]);
  });
});

test("a full navigation releases the document before a different post can be sent", async () => {
  await runExtension(await pregrantedExtension(), async (context, worker) => {
    const target = await startShare(context, worker);
    await target.goto(source);
    await expect.poll(() => sessions(worker)).toEqual([]);
    expect(target.isClosed()).toBe(false);
  });
});
