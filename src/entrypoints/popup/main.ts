import { i18n, type GeneratedI18nStructure } from "#i18n";
import { browser } from "wxt/browser";
import { access, hasAccess } from "../../auto-close/access.ts";
import { getSettings, saveSettings, type Settings } from "../../settings.ts";
import { compose, getPage } from "../../share/compose.ts";

function element<T extends HTMLElement>(id: string, type: { new (): T }): T {
  const node = document.getElementById(id);
  if (!(node instanceof type)) throw new Error(`Missing #${id}`);
  return node;
}

const error = element("error", HTMLElement);
const share = element("share", HTMLButtonElement);
const theme = element("theme", HTMLSelectElement);
const modes = document.querySelectorAll<HTMLInputElement>('input[name="mode"]');
const prefix = element("prefix", HTMLInputElement);
const prefixEnabled = element("prefix-enabled", HTMLInputElement);
const autoClose = element("auto-close", HTMLInputElement);
const allow = element("allow", HTMLButtonElement);
const text = element("text", HTMLElement);
const url = element("url", HTMLElement);
const permissionNotice = element("access", HTMLElement);

function localize() {
  type Label = HTMLElement & { dataset: { msg: keyof GeneratedI18nStructure } };
  document.documentElement.lang = browser.i18n.getUILanguage();
  for (const label of document.querySelectorAll<Label>("[data-msg]")) {
    label.textContent = i18n.t(label.dataset.msg);
  }
}

async function init() {
  localize();
  const [saved, [tab], granted] = await Promise.all([
    getSettings(),
    browser.tabs.query({ active: true, currentWindow: true }),
    hasAccess(),
  ]);
  const page = tab && getPage(tab);
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const settings = { ...saved };
  const pending = new Set<Partial<Settings>>();
  let writes = Promise.resolve();
  let canWatch = granted;

  function applyTheme() {
    document.documentElement.dataset.theme =
      settings.theme === "system" ? (dark.matches ? "dark" : "light") : settings.theme;
  }
  dark.addEventListener("change", applyTheme);

  function preview() {
    const draft = page && compose(page, settings);
    text.textContent = draft?.text ?? i18n.t("unsupported");
    url.textContent = url.title = draft?.url ?? "";
    prefix.hidden = !settings.enable_prefix;
    permissionNotice.hidden = !settings.enable_auto_close || canWatch;
    applyTheme();
  }

  function render() {
    prefix.value = settings.prefix_word;
    prefixEnabled.checked = settings.enable_prefix;
    autoClose.checked = settings.enable_auto_close;
    theme.value = settings.theme;
    for (const radio of modes) {
      radio.checked = settings.mode === radio.value;
    }
    preview();
  }

  function update(changes: Partial<Settings>) {
    Object.assign(settings, changes);
    preview();
    error.textContent = "";
    pending.add(changes);
    writes = writes.then(async () => {
      pending.delete(changes);
      try {
        await saveSettings(changes);
        Object.assign(saved, changes);
      } catch {
        Object.assign(settings, saved, ...pending);
        render();
        error.textContent = i18n.t("saveError");
      }
    });
    return writes;
  }

  async function changeAutoClose(enabled: boolean) {
    autoClose.disabled = allow.disabled = share.disabled = true;
    try {
      if (enabled && !canWatch) {
        canWatch = await browser.permissions.request(access);
        if (!canWatch) {
          error.textContent = i18n.t("denied");
          autoClose.checked = settings.enable_auto_close;
          return;
        }
      }
      await update({ enable_auto_close: enabled });
      if (!settings.enable_auto_close && canWatch) {
        await browser.permissions.remove(access);
        canWatch = false;
      }
    } catch {
      error.textContent = i18n.t("saveError");
      render();
    } finally {
      autoClose.disabled = allow.disabled = false;
      share.disabled = !page;
    }
  }

  theme.addEventListener("change", () => {
    const value = theme.value;
    if (value === "dark" || value === "light" || value === "system") void update({ theme: value });
  });
  for (const radio of modes) {
    radio.addEventListener("change", () => void update({ mode: radio.value === "window" ? "window" : "tab" }));
  }
  prefixEnabled.addEventListener("change", () => void update({ enable_prefix: prefixEnabled.checked }));
  prefix.addEventListener("input", () => void update({ prefix_word: prefix.value }));
  autoClose.addEventListener("change", () => void changeAutoClose(autoClose.checked));
  allow.addEventListener("click", () => void changeAutoClose(true));

  share.addEventListener("click", async () => {
    if (!page || tab?.id === undefined) return;
    share.disabled = true;
    try {
      await writes;
      const opened: unknown = await browser.runtime.sendMessage({ tabId: tab.id, url: page.url });
      if (opened !== true) throw new Error("Page unavailable");
      window.close();
    } catch {
      error.textContent = i18n.t("shareError");
      share.disabled = false;
    }
  });

  render();
  element("settings", HTMLFieldSetElement).disabled = theme.disabled = false;
  share.disabled = !page;
}

void init().catch(() => {
  error.textContent = i18n.t("readError");
});
