import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const outputDirectory = new URL("../.output/chrome-mv3/", import.meta.url);

function assert(condition, message) {
  if (!condition) throw new Error(`Verification failed: ${message}`);
}

async function readOutput(relativePath) {
  return readFile(new URL(relativePath, outputDirectory), "utf8");
}

const manifest = JSON.parse(await readOutput("manifest.json"));
const chunkNames = await readdir(new URL("chunks/", outputDirectory));
const assetNames = await readdir(new URL("assets/", outputDirectory));
const sidepanelChunkName = chunkNames.find((name) => name.startsWith("sidepanel-") && name.endsWith(".js"));
const sidepanelCssName = assetNames.find((name) => name.startsWith("sidepanel-") && name.endsWith(".css"));

assert(manifest.manifest_version === 3, "manifest must use MV3");
assert(manifest.background?.service_worker === "background.js", "background service worker is missing");
assert(manifest.side_panel?.default_path === "sidepanel.html", "side panel entry is missing");
assert(manifest.permissions?.includes("storage"), "storage permission is missing");
assert(manifest.permissions?.includes("sidePanel"), "sidePanel permission is missing");
assert(manifest.permissions?.includes("alarms"), "alarms permission is missing");
assert(manifest.permissions?.includes("notifications"), "notifications permission is missing");
assert(manifest.host_permissions?.includes("https://*.supabase.co/*"), "Supabase host permission is missing");
assert(manifest.host_permissions?.includes("https://api.dictionaryapi.dev/*"), "Dictionary API permission is missing");
assert(manifest.content_scripts?.some((entry) => entry.js?.includes("content-scripts/content.js")), "content script entry is missing");
assert(manifest.content_scripts?.every((entry) => !entry.css?.length), "content UI CSS must stay inside Shadow DOM");
assert(manifest.commands?.["open-side-panel"], "open-side-panel keyboard shortcut is missing");
assert(manifest.icons?.["128"] === "icon-128.png", "Chrome Web Store icon is missing");
assert(sidepanelChunkName, "main sidepanel chunk is missing");
assert(sidepanelCssName, "sidepanel stylesheet is missing");
assert(chunkNames.some((name) => name.startsWith("LearningHistoryPanel-")), "learning history lazy chunk is missing");
assert(chunkNames.some((name) => name.startsWith("QuizPanel-")), "quiz lazy chunk is missing");
assert(chunkNames.some((name) => name.startsWith("fsrs-scheduler-")), "FSRS lazy scheduler chunk is missing");

const [backgroundSource, contentSource, sidepanelSource, sidepanelCss] = await Promise.all([
  readOutput("background.js"),
  readOutput("content-scripts/content.js"),
  readOutput(join("chunks", sidepanelChunkName)),
  readOutput(join("assets", sidepanelCssName)),
]);

assert(backgroundSource.includes("ADD_SELECTED_WORD"), "background does not receive save messages");
assert(backgroundSource.includes("VOCABULARY_ADDED"), "background does not broadcast saved vocabulary");
assert(backgroundSource.includes("translate-word"), "Edge Function translation flow is missing");
assert(backgroundSource.includes("UNDO_ADDED_WORD"), "Undo flow is missing from background");
assert(backgroundSource.includes("VOCABULARY_DELETED"), "Undo does not notify the sidepanel");
assert(backgroundSource.includes("english-vocabulary-daily-reminder"), "daily reminder alarm is missing");
assert(backgroundSource.includes("Đến giờ học từ vựng"), "daily notification content is missing");
assert(contentSource.includes("ADD_SELECTED_WORD"), "content script does not send save messages");
assert(contentSource.includes("UNDO_ADDED_WORD"), "content Undo action is missing");
assert(contentSource.includes("siteAccessMode"), "website access settings are missing from content script");
assert(contentSource.includes("colorPalette"), "content save UI does not receive the selected color palette");
assert(contentSource.includes("tailwind-content-ui"), "Tailwind stylesheet is not mounted in Shadow DOM");
assert(contentSource.includes("Đang lưu từ"), "content loading state is missing");
assert(contentSource.includes("ev-loading-copy"), "content loading text layout is missing");
assert(contentSource.includes("ev-spinner-svg"), "content SVG loading spinner is missing");
assert(contentSource.includes("rotate(360deg)"), "content SVG loading spinner animation is missing");
assert(sidepanelSource.includes("VOCABULARY_ADDED"), "sidepanel does not listen for newly saved vocabulary");
assert(sidepanelSource.includes("Liquid Glass"), "Liquid Glass profile option is missing");
assert(sidepanelSource.includes("Web Speech API"), "pronunciation source setting is missing");
assert(sidepanelSource.includes("pronunciation_source"), "pronunciation source persistence is missing");
assert(sidepanelSource.includes("Nhắc học hằng ngày"), "daily reminder profile setting is missing");
assert(sidepanelSource.includes("Đang dùng FSRS"), "FSRS review status is missing");
assert(sidepanelCss.includes("prefers-reduced-motion"), "reduced-motion styles are missing");
assert(sidepanelCss.includes("focus-visible"), "keyboard focus styles are missing");
assert(sidepanelCss.includes("data-ui-style=liquid_glass"), "Liquid Glass styles are missing");
assert(sidepanelCss.includes("data-color-palette=ocean"), "color palette styles are missing");
assert(sidepanelCss.includes("data-dark=true"), "dark mode styles are missing");

console.log("✓ Manifest, chunks, Shadow DOM UI and save-to-sidebar message flow verified.");
