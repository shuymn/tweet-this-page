import { beforeEach, expect, it, vi } from "vitest";
import background from "./entrypoints/background.ts";

type Tab = { url: string; title: string; windowId: number };
type MenuClick = (info: { menuItemId: string }, tab: Tab) => void;
type Command = (name: string, tab?: Tab) => void;

const api = vi.hoisted(() => ({
  contextMenus: {
    create: vi.fn<(details: object) => void>(),
    removeAll: (done: () => void) => done(),
    onClicked: { addListener: vi.fn<(click: MenuClick) => void>() },
  },
  commands: { onCommand: { addListener: vi.fn<(command: Command) => void>() } },
  runtime: {
    onInstalled: { addListener: (install: () => void) => install() },
    onMessage: { addListener: vi.fn<(listener: unknown) => void>() },
  },
  permissions: {
    contains: vi.fn<() => Promise<boolean>>(),
    onRemoved: { addListener: vi.fn<(listener: unknown) => void>() },
  },
  storage: { local: { get: vi.fn<() => Promise<Record<string, unknown>>>() } },
  tabs: {
    create: vi.fn<(details: object) => Promise<{ id: number }>>(),
    onRemoved: { addListener: vi.fn<(listener: unknown) => void>() },
  },
  windows: {
    create: vi.fn<(details: object) => Promise<{ tabs: { id: number }[] }>>(),
    get: vi.fn<(id: number) => Promise<object>>(),
  },
}));

vi.mock("wxt/browser", () => ({ browser: api }));
vi.mock("#i18n", () => ({ i18n: { t: () => "Share this page on X" } }));

const tab = { title: "Page", url: "https://example.org/?a=1&b=2", windowId: 42 };
const intent = "https://x.com/intent/post?url=https%3A%2F%2Fexample.org%2F%3Fa%3D1%26b%3D2&text=Page";

beforeEach(() => {
  vi.resetAllMocks();
  background.main();
});

it("uses the right-clicked page in its original window even when optional permissions are missing", async () => {
  expect(api.contextMenus.create).toHaveBeenCalledWith({
    id: "tweet-this-page",
    title: "Share this page on X",
    contexts: ["page"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  });
  api.storage.local.get.mockResolvedValue({ enable_prefix: false, enable_auto_close: true });
  api.tabs.create.mockResolvedValue({ id: 3 });
  api.permissions.contains.mockResolvedValue(false);
  const click = api.contextMenus.onClicked.addListener.mock.calls[0]?.[0];
  if (!click) throw new Error("No menu handler");
  click({ menuItemId: "another-menu" }, tab);
  click({ menuItemId: "tweet-this-page" }, tab);
  await vi.waitFor(() => expect(api.permissions.contains).toHaveBeenCalledOnce());
  expect(api.tabs.create).toHaveBeenCalledExactlyOnceWith({ windowId: 42, url: intent });
  expect(api.windows.create).not.toHaveBeenCalled();
});

it("uses the keyboard command's source window for positioning", async () => {
  api.storage.local.get.mockResolvedValue({ mode: "window", prefix_word: "" });
  api.windows.get.mockResolvedValue({ left: 100, top: 200, width: 1000, height: 1000 });
  api.windows.create.mockResolvedValue({ tabs: [{ id: 4 }] });
  const command = api.commands.onCommand.addListener.mock.calls[0]?.[0];
  if (!command) throw new Error("No command handler");
  command("share-page");
  command("unrelated", tab);
  command("share-page", tab);
  await vi.waitFor(() =>
    expect(api.windows.create).toHaveBeenCalledExactlyOnceWith({
      url: intent,
      focused: true,
      type: "popup",
      width: 650,
      height: 800,
      left: 275,
      top: 300,
    }),
  );
  expect(api.windows.get).toHaveBeenCalledWith(42);
  expect(api.tabs.create).not.toHaveBeenCalled();
  expect(api.permissions.contains).not.toHaveBeenCalled();
});
