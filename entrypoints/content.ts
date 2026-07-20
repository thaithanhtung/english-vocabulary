import contentUiCss from "./content-ui.css?inline";

const ENGLISH_WORD_PATTERN = /^[a-z]+(?:['’-][a-z]+)*$/i;
const PROFILE_CACHE_KEY = "english-vocabulary-profile-settings";

interface CachedSiteSettings {
  siteAccessMode?: "all" | "include" | "exclude";
  siteList?: string[];
  colorPalette?: "forest" | "ocean" | "sunset" | "violet";
}

const COLOR_PALETTES = new Set(["forest", "ocean", "sunset", "violet"]);

function getColorPalette(settings: CachedSiteSettings | undefined): string {
  return settings?.colorPalette && COLOR_PALETTES.has(settings.colorPalette)
    ? settings.colorPalette
    : "forest";
}

function matchesConfiguredSite(hostname: string, configuredSite: string): boolean {
  const normalizedSite = configuredSite.trim().toLocaleLowerCase("en").replace(/^\*\./, "");
  return Boolean(normalizedSite) && (hostname === normalizedSite || hostname.endsWith(`.${normalizedSite}`));
}

function isSiteEnabled(hostname: string, settings: CachedSiteSettings | undefined): boolean {
  const mode = settings?.siteAccessMode ?? "all";
  const siteList = Array.isArray(settings?.siteList) ? settings.siteList : [];
  if (mode === "all") return true;
  const listed = siteList.some((site) => matchesConfiguredSite(hostname, site));
  return mode === "include" ? listed : !listed;
}

interface AddSelectedWordResult {
  ok: boolean;
  message: string;
  vocabulary?: { id: string; word: string; meaning: string; phonetic: string | null };
}

interface UndoAddedWordResult {
  ok: boolean;
  message: string;
}

export default defineContentScript({
  matches: ["<all_urls>"],
  async main() {
    const storedProfile = await chrome.storage.local.get(PROFILE_CACHE_KEY);
    let cachedSettings = storedProfile[PROFILE_CACHE_KEY] as CachedSiteSettings | undefined;
    let siteEnabled = isSiteEnabled(location.hostname.toLocaleLowerCase("en"), cachedSettings);
    const host = document.createElement("div");
    host.id = "english-vocabulary-extension-root";
    host.dataset.palette = getColorPalette(cachedSettings);
    const shadow = host.attachShadow({ mode: "open" });
    document.documentElement.append(host);
    host.style.display = siteEnabled ? "" : "none";

    const tailwindStyle = document.createElement("style");
    tailwindStyle.dataset.source = "tailwind-content-ui";
    tailwindStyle.textContent = contentUiCss;

    const wrapper = document.createElement("div");
    wrapper.className = "ev-wrap";
    wrapper.setAttribute("aria-live", "polite");
    const button = document.createElement("button");
    button.className = "ev-button";
    button.type = "button";
    wrapper.append(button);
    shadow.append(tailwindStyle, wrapper);

    let selectedWord = "";
    let selectedUrl = "";
    let selectedContext = "";
    let selectedPageTitle = "";
    let selectedDomain = "";
    let selectionCenterX = 0;
    let isSaving = false;
    let hideTimer: number | undefined;

    function hide() {
      wrapper.style.display = "none";
    }

    function resetButton() {
      button.disabled = false;
      button.dataset.loading = "false";
      button.innerHTML = '<span class="ev-plus" aria-hidden="true">+</span><span>Thêm vào từ điển</span>';
    }

    function centerWrapper(width: number) {
      const left = Math.min(
        Math.max(8, selectionCenterX - width / 2),
        Math.max(8, innerWidth - width - 8),
      );
      wrapper.style.left = `${left}px`;
    }

    function showResult(result: AddSelectedWordResult, successLabel = "Đã lưu thành công") {
      window.clearTimeout(hideTimer);
      const card = document.createElement("div");
      card.className = "ev-result";
      card.dataset.status = result.ok ? "success" : "error";
      card.setAttribute("role", "status");

      const icon = document.createElement("div");
      icon.className = "ev-result-icon";
      icon.innerHTML = result.ok
        ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle class="ev-check-circle" cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path class="ev-check-mark" d="m8 12.2 2.6 2.6 5.7-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
        : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="m9 9 6 6m0-6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

      const copy = document.createElement("div");
      copy.className = "ev-result-copy";
      const label = document.createElement("div");
      label.className = "ev-result-label";
      label.textContent = result.ok ? successLabel : "Chưa thể lưu";
      copy.append(label);

      if (result.ok && result.vocabulary) {
        const wordLine = document.createElement("div");
        wordLine.className = "ev-result-word";
        wordLine.textContent = `${result.vocabulary.word}${result.vocabulary.phonetic ? `  ${result.vocabulary.phonetic}` : ""}`;
        const meaningLine = document.createElement("div");
        meaningLine.className = "ev-result-meaning";
        meaningLine.textContent = result.vocabulary.meaning;
        copy.append(wordLine, meaningLine);
      } else {
        const messageLine = document.createElement("div");
        messageLine.className = "ev-result-message";
        messageLine.textContent = result.message;
        copy.append(messageLine);
      }

      card.append(icon, copy);
      if (result.ok && result.vocabulary) {
        const undoButton = document.createElement("button");
        undoButton.className = "ev-result-action";
        undoButton.type = "button";
        undoButton.textContent = "Hoàn tác";
        undoButton.addEventListener("mousedown", (event) => event.preventDefault());
        undoButton.addEventListener("click", async () => {
          undoButton.disabled = true;
          undoButton.textContent = "Đang hoàn tác…";
          try {
            const undoResult = await chrome.runtime.sendMessage({
              type: "UNDO_ADDED_WORD",
              vocabularyId: result.vocabulary?.id,
            }) as UndoAddedWordResult;
            showResult({ ok: undoResult.ok, message: undoResult.message }, undoResult.ok ? "Đã hoàn tác" : undefined);
          } catch {
            showResult({ ok: false, message: "Không thể hoàn tác. Hãy mở sidebar để xóa từ." });
          }
        });
        card.append(undoButton);
      }
      centerWrapper(Math.min(308, innerWidth - 16));
      wrapper.replaceChildren(card);
      wrapper.style.display = "block";
      hideTimer = window.setTimeout(() => {
        isSaving = false;
        hide();
        wrapper.replaceChildren(button);
        resetButton();
      }, result.ok ? 4200 : 4800);
    }

    function showLoading(word: string) {
      window.clearTimeout(hideTimer);
      const card = document.createElement("div");
      card.className = "ev-result";
      card.dataset.status = "loading";
      card.setAttribute("role", "status");
      card.setAttribute("aria-busy", "true");
      card.setAttribute("aria-label", `Đang lưu từ ${word}`);

      const icon = document.createElement("div");
      icon.className = "ev-result-icon";
      icon.innerHTML = '<svg class="ev-spinner-svg" aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle class="ev-spinner-track" cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5"/><path class="ev-spinner-head" d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
      const spinner = icon.querySelector<SVGSVGElement>(".ev-spinner-svg");
      spinner?.animate(
        [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
        { duration: 720, iterations: Infinity, easing: "linear" },
      );

      const copy = document.createElement("div");
      copy.className = "ev-result-copy ev-loading-copy";
      const label = document.createElement("div");
      label.className = "ev-result-label";
      label.textContent = "Đang lưu từ";
      const wordLine = document.createElement("div");
      wordLine.className = "ev-result-word";
      wordLine.textContent = word;
      const detail = document.createElement("div");
      detail.className = "ev-result-meaning";
      detail.textContent = "Đang tra nghĩa và phiên âm…";
      copy.append(label, wordLine, detail);
      card.append(icon, copy);

      centerWrapper(Math.min(308, innerWidth - 16));
      wrapper.replaceChildren(card);
      wrapper.style.display = "block";
    }

    function showForSelection() {
      if (isSaving || !siteEnabled) return;
      window.clearTimeout(hideTimer);
      const selection = window.getSelection();
      const word = selection?.toString().trim() ?? "";
      if (!selection || selection.rangeCount === 0 || !ENGLISH_WORD_PATTERN.test(word)) {
        hide();
        return;
      }

      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) return;

      selectedWord = word;
      selectedUrl = location.href;
      selectedPageTitle = document.title.trim().slice(0, 300);
      selectedDomain = location.hostname;
      const selectedNode = selection.getRangeAt(0).commonAncestorContainer;
      const selectedElement = selectedNode instanceof Element ? selectedNode : selectedNode.parentElement;
      const contextElement = selectedElement?.closest(
        "p,li,blockquote,figcaption,td,th,h1,h2,h3,h4,h5,h6,article",
      ) ?? selectedElement;
      selectedContext = (contextElement?.textContent ?? word)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 800);
      selectionCenterX = rect.left + rect.width / 2;
      wrapper.replaceChildren(button);
      resetButton();
      wrapper.style.display = "block";

      const top = rect.bottom + 8 + 42 < innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - 44);
      centerWrapper(180);
      wrapper.style.top = `${top}px`;
    }

    document.addEventListener("mouseup", (event) => {
      if (event.composedPath().includes(host)) return;
      window.setTimeout(showForSelection, 0);
    });
    document.addEventListener("keyup", (event) => {
      if (event.key === "Shift" || event.key.startsWith("Arrow")) showForSelection();
    });
    document.addEventListener("mousedown", (event) => {
      if (!event.composedPath().includes(host)) hide();
    });
    window.addEventListener("scroll", hide, { passive: true });
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !changes[PROFILE_CACHE_KEY]) return;
      cachedSettings = changes[PROFILE_CACHE_KEY].newValue as CachedSiteSettings | undefined;
      siteEnabled = isSiteEnabled(
        location.hostname.toLocaleLowerCase("en"),
        cachedSettings,
      );
      host.dataset.palette = getColorPalette(cachedSettings);
      host.style.display = siteEnabled ? "" : "none";
      if (!siteEnabled) hide();
    });

    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", async () => {
      isSaving = true;
      button.disabled = true;
      button.dataset.loading = "true";
      showLoading(selectedWord);

      try {
        const [result] = await Promise.all([
          chrome.runtime.sendMessage({
            type: "ADD_SELECTED_WORD",
            word: selectedWord,
            sourceUrl: selectedUrl,
            sourceTitle: selectedPageTitle,
            sourceDomain: selectedDomain,
            contextSentence: selectedContext,
          }) as Promise<AddSelectedWordResult>,
          new Promise<void>((resolve) => window.setTimeout(resolve, 2_000)),
        ]);
        showResult(result);
      } catch {
        showResult({
          ok: false,
          message: "Extension vừa được cập nhật. Hãy tải lại trang và thử lại.",
        });
      }
    });

    resetButton();
  },
});
