import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/i18n/module"],
  srcDir: "src",
  publicDir: "src/public",
  outDir: "dist",
  imports: false,
  manifest: {
    name: "__MSG_extName__",
    description: "__MSG_extDescription__",
    default_locale: "en",
    minimum_chrome_version: "106",
    permissions: ["contextMenus", "activeTab", "storage"],
    optional_permissions: ["scripting"],
    optional_host_permissions: ["https://x.com/*"],
    commands: {
      "share-page": { description: "__MSG_sharePage__" },
    },
  },
});
