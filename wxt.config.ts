import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: "English Vocabulary Notebook",
    description: "Lưu và ôn tập từ vựng tiếng Anh khi duyệt web.",
    permissions: ["storage", "sidePanel", "alarms", "notifications"],
    host_permissions: [
      "https://*.supabase.co/*",
      "https://api.dictionaryapi.dev/*",
    ],
    icons: {
      16: "icon-16.png",
      32: "icon-32.png",
      48: "icon-48.png",
      128: "icon-128.png",
    },
    action: {
      default_icon: {
        16: "icon-16.png",
        32: "icon-32.png",
      },
      default_title: "Mở English Vocabulary Notebook",
    },
    side_panel: {
      default_path: "sidepanel.html",
    },
    commands: {
      "open-side-panel": {
        suggested_key: {
          default: "Alt+Shift+E",
          mac: "Command+Shift+E",
        },
        description: "Mở English Vocabulary Notebook",
      },
    },
  },
});
