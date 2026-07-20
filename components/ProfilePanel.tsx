import { useEffect, useState } from "react";
import {
  DEFAULT_PRONUNCIATION_ACCENT,
  DEFAULT_PRONUNCIATION_SOURCE,
  DEFAULT_DAILY_REMINDER_ENABLED,
  DEFAULT_DAILY_REMINDER_TIME,
  DEFAULT_TRANSLATION_MODE,
  DEFAULT_COLOR_PALETTE,
  DEFAULT_COLOR_SCHEME,
  DEFAULT_SITE_ACCESS_MODE,
  DEFAULT_UI_STYLE,
  getProfileSettings,
  updateProfileSettings,
} from "../lib/profile-service";
import type { ColorPalette, ColorScheme, PronunciationAccent, PronunciationSource, SiteAccessMode, TranslationMode, UiStyle, UserProfileSettings } from "../types/profile";

interface ProfilePanelProps {
  email: string;
  onSettingsChange?: (settings: UserProfileSettings) => void;
}

const MODE_OPTIONS: Array<{
  value: TranslationMode;
  title: string;
  badge: string;
  description: string;
}> = [
  {
    value: "free_vi",
    title: "Tiếng Việt miễn phí",
    badge: "Không dùng OpenAI",
    description: "Dịch nghĩa phổ biến bằng MyMemory qua Edge Function. Không phân tích sâu câu ngữ cảnh.",
  },
  {
    value: "contextual_ai",
    title: "AI theo ngữ cảnh",
    badge: "Có phí OpenAI",
    description: "Dịch nghĩa tiếng Việt phù hợp với câu đang đọc. Gọi Edge Function và OpenAI khi cache chưa có.",
  },
  {
    value: "english_dictionary",
    title: "Từ điển Anh–Anh",
    badge: "Miễn phí hoàn toàn",
    description: "Chỉ gọi Dictionary API để lấy định nghĩa tiếng Anh, phiên âm và ví dụ. Không gọi Edge Function.",
  },
];

const UI_STYLE_OPTIONS: Array<{ value: UiStyle; title: string; description: string }> = [
  { value: "classic", title: "Classic", description: "Gọn gàng, rõ ràng và tập trung vào nội dung." },
  { value: "liquid_glass", title: "Liquid Glass", description: "Trong suốt, phản chiếu màu và có chiều sâu." },
];

const PALETTE_OPTIONS: Array<{ value: ColorPalette; title: string; colors: [string, string, string] }> = [
  { value: "forest", title: "Rừng xanh", colors: ["#286044", "#6aa37d", "#b65d34"] },
  { value: "ocean", title: "Đại dương", colors: ["#25637a", "#67a9bd", "#d07a45"] },
  { value: "sunset", title: "Hoàng hôn", colors: ["#9a4d36", "#d07a45", "#e0a348"] },
  { value: "violet", title: "Tím", colors: ["#65508f", "#9b7fc4", "#c46686"] },
];

const COLOR_SCHEME_OPTIONS: Array<{ value: ColorScheme; title: string; icon: string }> = [
  { value: "light", title: "Sáng", icon: "☀" },
  { value: "dark", title: "Tối", icon: "☾" },
  { value: "system", title: "Hệ thống", icon: "◐" },
];

const PRONUNCIATION_SOURCE_OPTIONS: Array<{ value: PronunciationSource; title: string; description: string; icon: string }> = [
  { value: "audio_url", title: "Audio thật (URL)", description: "Phát file từ Dictionary API; tự dùng Web Speech nếu URL thiếu hoặc lỗi.", icon: "♪" },
  { value: "web_speech", title: "Web Speech API", description: "Luôn phát bằng giọng có sẵn trong Chrome và bỏ qua audio URL.", icon: "◖" },
];

const SITE_ACCESS_OPTIONS: Array<{ value: SiteAccessMode; title: string; description: string }> = [
  { value: "all", title: "Mọi website", description: "Hiển thị nút lưu trên tất cả trang được Chrome cho phép." },
  { value: "include", title: "Chỉ danh sách", description: "Chỉ bật trên các domain được nhập bên dưới." },
  { value: "exclude", title: "Trừ danh sách", description: "Bật mọi nơi ngoại trừ các domain bên dưới." },
];

function parseSiteList(value: string): string[] {
  return Array.from(new Set(value
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLocaleLowerCase("en"))
    .map((item) => item.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].replace(/^\*\./, ""))
    .filter(Boolean)))
    .slice(0, 100);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Không thể cập nhật profile.";
}

export default function ProfilePanel({ email, onSettingsChange }: ProfilePanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [savedMode, setSavedMode] = useState<TranslationMode>(DEFAULT_TRANSLATION_MODE);
  const [draftMode, setDraftMode] = useState<TranslationMode>(DEFAULT_TRANSLATION_MODE);
  const [savedAccent, setSavedAccent] = useState<PronunciationAccent>(DEFAULT_PRONUNCIATION_ACCENT);
  const [draftAccent, setDraftAccent] = useState<PronunciationAccent>(DEFAULT_PRONUNCIATION_ACCENT);
  const [savedPronunciationSource, setSavedPronunciationSource] = useState<PronunciationSource>(DEFAULT_PRONUNCIATION_SOURCE);
  const [draftPronunciationSource, setDraftPronunciationSource] = useState<PronunciationSource>(DEFAULT_PRONUNCIATION_SOURCE);
  const [savedDailyReminderEnabled, setSavedDailyReminderEnabled] = useState(DEFAULT_DAILY_REMINDER_ENABLED);
  const [draftDailyReminderEnabled, setDraftDailyReminderEnabled] = useState(DEFAULT_DAILY_REMINDER_ENABLED);
  const [savedDailyReminderTime, setSavedDailyReminderTime] = useState(DEFAULT_DAILY_REMINDER_TIME);
  const [draftDailyReminderTime, setDraftDailyReminderTime] = useState(DEFAULT_DAILY_REMINDER_TIME);
  const [savedUiStyle, setSavedUiStyle] = useState<UiStyle>(DEFAULT_UI_STYLE);
  const [draftUiStyle, setDraftUiStyle] = useState<UiStyle>(DEFAULT_UI_STYLE);
  const [savedPalette, setSavedPalette] = useState<ColorPalette>(DEFAULT_COLOR_PALETTE);
  const [draftPalette, setDraftPalette] = useState<ColorPalette>(DEFAULT_COLOR_PALETTE);
  const [savedColorScheme, setSavedColorScheme] = useState<ColorScheme>(DEFAULT_COLOR_SCHEME);
  const [draftColorScheme, setDraftColorScheme] = useState<ColorScheme>(DEFAULT_COLOR_SCHEME);
  const [savedSiteAccessMode, setSavedSiteAccessMode] = useState<SiteAccessMode>(DEFAULT_SITE_ACCESS_MODE);
  const [draftSiteAccessMode, setDraftSiteAccessMode] = useState<SiteAccessMode>(DEFAULT_SITE_ACCESS_MODE);
  const [savedSiteList, setSavedSiteList] = useState("");
  const [draftSiteList, setDraftSiteList] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void getProfileSettings()
      .then((settings) => {
        if (!active) return;
        setSavedMode(settings.translationMode);
        setDraftMode(settings.translationMode);
        setSavedAccent(settings.pronunciationAccent);
        setDraftAccent(settings.pronunciationAccent);
        setSavedPronunciationSource(settings.pronunciationSource);
        setDraftPronunciationSource(settings.pronunciationSource);
        setSavedDailyReminderEnabled(settings.dailyReminderEnabled);
        setDraftDailyReminderEnabled(settings.dailyReminderEnabled);
        setSavedDailyReminderTime(settings.dailyReminderTime);
        setDraftDailyReminderTime(settings.dailyReminderTime);
        setSavedUiStyle(settings.uiStyle);
        setDraftUiStyle(settings.uiStyle);
        setSavedPalette(settings.colorPalette);
        setDraftPalette(settings.colorPalette);
        setSavedColorScheme(settings.colorScheme);
        setDraftColorScheme(settings.colorScheme);
        setSavedSiteAccessMode(settings.siteAccessMode);
        setDraftSiteAccessMode(settings.siteAccessMode);
        const siteListText = settings.siteList.join("\n");
        setSavedSiteList(siteListText);
        setDraftSiteList(siteListText);
        onSettingsChange?.(settings);
      })
      .catch((error) => {
        if (active) setMessage(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [onSettingsChange]);

  useEffect(() => {
    const root = document.documentElement;
    const darkModeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const applyAppearance = () => {
      root.dataset.uiStyle = draftUiStyle;
      root.dataset.colorPalette = draftPalette;
      root.dataset.colorScheme = draftColorScheme;
      root.dataset.dark = String(draftColorScheme === "dark" || (draftColorScheme === "system" && darkModeQuery.matches));
    };
    applyAppearance();
    darkModeQuery.addEventListener("change", applyAppearance);
    return () => darkModeQuery.removeEventListener("change", applyAppearance);
  }, [draftColorScheme, draftPalette, draftUiStyle]);

  async function saveProfile() {
    setSaving(true);
    setMessage("");
    try {
      const settings = await updateProfileSettings(
        draftMode,
        draftAccent,
        draftPronunciationSource,
        draftDailyReminderEnabled,
        draftDailyReminderTime,
        draftUiStyle,
        draftPalette,
        draftColorScheme,
        draftSiteAccessMode,
        parseSiteList(draftSiteList),
      );
      setSavedMode(settings.translationMode);
      setSavedAccent(settings.pronunciationAccent);
      setSavedPronunciationSource(settings.pronunciationSource);
      setSavedDailyReminderEnabled(settings.dailyReminderEnabled);
      setSavedDailyReminderTime(settings.dailyReminderTime);
      setSavedUiStyle(settings.uiStyle);
      setSavedPalette(settings.colorPalette);
      setSavedColorScheme(settings.colorScheme);
      setSavedSiteAccessMode(settings.siteAccessMode);
      const siteListText = settings.siteList.join("\n");
      setSavedSiteList(siteListText);
      setDraftSiteList(siteListText);
      onSettingsChange?.(settings);
      setMessage("Đã cập nhật giao diện và cài đặt học từ.");
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const activeOption = MODE_OPTIONS.find((option) => option.value === savedMode) ?? MODE_OPTIONS[0];
  const activeUiStyle = UI_STYLE_OPTIONS.find((option) => option.value === savedUiStyle) ?? UI_STYLE_OPTIONS[0];
  const profileBusy = loading || saving;
  const normalizedDraftSiteList = parseSiteList(draftSiteList).join("\n");
  const hasUnsavedChanges = draftMode !== savedMode
    || draftAccent !== savedAccent
    || draftPronunciationSource !== savedPronunciationSource
    || draftDailyReminderEnabled !== savedDailyReminderEnabled
    || draftDailyReminderTime !== savedDailyReminderTime
    || draftUiStyle !== savedUiStyle
    || draftPalette !== savedPalette
    || draftColorScheme !== savedColorScheme
    || draftSiteAccessMode !== savedSiteAccessMode
    || normalizedDraftSiteList !== savedSiteList;

  return (
    <section className={`profile-panel mt-[18px] overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_9px_28px_rgba(45,55,47,.06)]${expanded ? " is-expanded" : ""}`} aria-labelledby="profile-title">
      <button className="profile-summary grid min-h-[68px] w-full grid-cols-[42px_1fr_auto] items-center gap-2.5 rounded-none bg-transparent px-[13px] py-[11px] text-left text-[#34443a] hover:bg-[#f6f1e7] hover:text-brand" type="button" aria-expanded={expanded} aria-controls="profile-content" onClick={() => setExpanded((current) => !current)}>
        <span className="profile-avatar grid size-[42px] place-items-center rounded-[13px] bg-[linear-gradient(145deg,#39775a,#245b40)] font-serif-display text-[19px] font-extrabold text-white shadow-[0_5px_14px_rgba(39,92,64,.18)]" aria-hidden="true">{email.charAt(0).toLocaleUpperCase() || "U"}</span>
        <span className="min-w-0"><strong className="block font-serif-display text-[15px]" id="profile-title">Profile & cài đặt</strong><small className="mt-[3px] block truncate text-[9px] text-[#818780]">{loading ? "Đang tải cài đặt…" : `${activeUiStyle.title} · ${activeOption.title}`}</small></span>
        <i className={`text-lg not-italic text-[#888d88] transition-transform duration-200${expanded ? " rotate-180" : ""}`} aria-hidden="true">⌄</i>
      </button>

      {expanded ? (
        <div className="profile-content animate-[answer-enter_.2s_ease-out_both] border-t border-[#e6e0d4] px-[13px] pb-[14px]" id="profile-content">
          <div className="profile-email grid gap-[3px] py-[11px]"><span className="text-[8px] font-extrabold tracking-[.06em] text-[#92968f] uppercase">Tài khoản</span><strong className="truncate text-[10px] text-[#536058]">{email}</strong></div>
          <div className="profile-setting-heading mb-[9px] mt-[5px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Kiểu giao diện</strong><span className="text-[8px] text-[#92968f]">Preview ngay khi chọn</span></div>
          <div className="grid grid-cols-2 gap-[7px]" role="radiogroup" aria-label="Kiểu giao diện">
            {UI_STYLE_OPTIONS.map((option) => {
              const selected = draftUiStyle === option.value;
              return (
                <button className={`grid min-h-[94px] grid-rows-[42px_auto_auto] gap-1 rounded-[11px] border p-2 text-left transition-colors hover:border-[#9fbbaa]${selected ? " border-brand bg-brand-soft text-brand shadow-[inset_0_0_0_1px_var(--color-brand)]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={option.value} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftUiStyle(option.value); setMessage(""); }}>
                  <span className={`relative block h-[42px] overflow-hidden rounded-lg border${option.value === "liquid_glass" ? " border-white/70 bg-[linear-gradient(135deg,rgba(255,255,255,.78),rgba(255,255,255,.24))] shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_5px_14px_rgba(50,80,68,.14)] backdrop-blur" : " border-[#ded8cb] bg-paper"}`} aria-hidden="true">
                    <i className={`absolute top-2 left-2 h-1.5 w-1/2 rounded-full${option.value === "liquid_glass" ? " bg-white/80" : " bg-brand/70"}`} /><i className={`absolute right-2 bottom-2 left-2 h-3 rounded-md${option.value === "liquid_glass" ? " bg-brand/20" : " bg-[#e7e2d8]"}`} />
                  </span>
                  <strong className="text-[10px]">{option.title}</strong><small className="text-[8px] leading-[1.35] text-[#7e847f]">{option.description}</small>
                </button>
              );
            })}
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Bảng màu</strong><span className="text-[8px] text-[#92968f]">Màu chủ đạo của ứng dụng</span></div>
          <div className="grid grid-cols-2 gap-[7px]" role="radiogroup" aria-label="Bảng màu giao diện">
            {PALETTE_OPTIONS.map((palette) => {
              const selected = draftPalette === palette.value;
              return <button className={`flex min-h-[42px] items-center gap-2 rounded-[9px] border px-2 text-left hover:border-[#9fbbaa]${selected ? " border-brand bg-brand-soft text-brand shadow-[inset_0_0_0_1px_var(--color-brand)]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={palette.value} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftPalette(palette.value); setMessage(""); }}><span className="flex shrink-0 -space-x-1" aria-hidden="true">{palette.colors.map((color) => <i className="size-4 rounded-full border-2 border-white" style={{ backgroundColor: color }} key={color} />)}</span><strong className="truncate text-[9px]">{palette.title}</strong></button>;
            })}
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Chế độ màu</strong><span className="text-[8px] text-[#92968f]">Sáng, tối hoặc theo thiết bị</span></div>
          <div className="grid grid-cols-3 gap-[7px]" role="radiogroup" aria-label="Chế độ màu giao diện">
            {COLOR_SCHEME_OPTIONS.map((scheme) => {
              const selected = draftColorScheme === scheme.value;
              return <button className={`grid min-h-[54px] place-content-center justify-items-center gap-1 rounded-[9px] border px-1 text-center hover:border-[#9fbbaa]${selected ? " border-brand bg-brand-soft text-brand shadow-[inset_0_0_0_1px_var(--color-brand)]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={scheme.value} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftColorScheme(scheme.value); setMessage(""); }}><span className="text-base leading-none" aria-hidden="true">{scheme.icon}</span><strong className="text-[8px]">{scheme.title}</strong></button>;
            })}
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Nguồn tra nghĩa khi lưu từ</strong><span className="text-[8px] text-[#92968f]">Chọn mức chi phí phù hợp</span></div>
          <div className="translation-mode-list grid gap-[7px]">
            {MODE_OPTIONS.map((option) => (
              <label className={`translation-mode-option relative m-0 grid cursor-pointer grid-cols-[18px_1fr] items-start gap-2 rounded-[11px] border p-2.5 hover:border-[#9fbbaa] hover:bg-[#f5f9f6]${draftMode === option.value ? " is-selected border-[#39775a] bg-brand-soft shadow-[inset_0_0_0_1px_#39775a]" : " border-[#ded8cb] bg-white/60"}`} key={option.value}>
                <input className="sr-only" type="radio" name="translation-mode" value={option.value} checked={draftMode === option.value} disabled={loading || saving} onChange={() => { setDraftMode(option.value); setMessage(""); }} />
                <span className={`translation-radio mt-px grid size-[17px] place-items-center rounded-full bg-white${draftMode === option.value ? " border-[5px] border-[#39775a]" : " border-[1.5px] border-[#aaa99f]"}`} aria-hidden="true" />
                <span className="min-w-0"><strong className="text-[10px] text-[#3d4a42]">{option.title}</strong><b className={`float-right ml-[5px] rounded-full px-[5px] py-[3px] text-[7px]${draftMode === option.value ? " bg-[#d5e9dc] text-brand" : " bg-[#eee9de] text-[#8b6b55]"}`}>{option.badge}</b><small className="mt-[5px] block clear-both text-[8px] leading-[1.4] font-semibold text-[#7e847f]">{option.description}</small></span>
              </label>
            ))}
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Nguồn phát âm</strong><span className="text-[8px] text-[#92968f]">Áp dụng cho mọi nút loa</span></div>
          <div className="grid grid-cols-2 gap-[7px] max-[380px]:grid-cols-1" role="radiogroup" aria-label="Nguồn phát âm">
            {PRONUNCIATION_SOURCE_OPTIONS.map((option) => {
              const selected = draftPronunciationSource === option.value;
              return <button className={`grid min-h-[74px] grid-cols-[28px_1fr] grid-rows-[auto_1fr] gap-x-2 rounded-[10px] border p-2.5 text-left hover:border-[#9fbbaa] hover:bg-[#f5f9f6]${selected ? " border-brand bg-brand-soft text-brand shadow-[inset_0_0_0_1px_var(--color-brand)]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={option.value} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftPronunciationSource(option.value); setMessage(""); }}><span className="row-span-2 grid size-7 place-items-center rounded-lg bg-brand/10 text-base text-brand" aria-hidden="true">{option.icon}</span><strong className="self-end text-[10px]">{option.title}</strong><small className="mt-1 text-[8px] leading-[1.35] text-[#7e847f]">{option.description}</small></button>;
            })}
          </div>
          <div className="profile-setting-heading pronunciation-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Giọng phát âm</strong><span className="text-[8px] text-[#92968f]">Dùng cho từ mới và Web Speech</span></div>
          <div className="accent-options grid grid-cols-2 gap-[7px]" role="radiogroup" aria-label="Giọng phát âm tiếng Anh">
            {(["en-US", "en-GB"] as const).map((accent) => {
              const selected = draftAccent === accent;
              return <button className={`grid min-h-[58px] grid-cols-[auto_1fr] grid-rows-2 items-center gap-x-[7px] rounded-[9px] border p-2 text-left hover:border-[#9fbbaa] hover:bg-[#f5f9f6]${selected ? " is-selected border-[#39775a] bg-brand-soft text-brand shadow-[inset_0_0_0_1px_#39775a]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={accent} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftAccent(accent); setMessage(""); }}><span className="row-span-2 text-[19px]">{accent === "en-US" ? "🇺🇸" : "🇬🇧"}</span><strong className="self-end text-[10px]">{accent === "en-US" ? "Anh-Mỹ" : "Anh-Anh"}</strong><small className="self-start text-[8px] text-[#8a908b]">{accent}</small></button>;
            })}
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Nhắc học hằng ngày</strong><span className="text-[8px] text-[#92968f]">Thông báo từ Chrome</span></div>
          <div className="daily-reminder-setting grid grid-cols-[1fr_92px] items-center gap-2.5 rounded-[11px] border border-[#ded8cb] bg-white/60 p-2.5 max-[360px]:grid-cols-1">
            <label className="m-0 flex min-w-0 cursor-pointer items-start gap-2.5 text-left"><input className="mt-1 size-4 shrink-0 accent-[var(--color-brand)]" type="checkbox" checked={draftDailyReminderEnabled} disabled={loading || saving} onChange={(event) => { setDraftDailyReminderEnabled(event.target.checked); setMessage(""); }} /><span><strong className="block text-[10px] text-[#3d4a42]">Bật lời nhắc ôn từ</strong><small className="mt-1 block text-[8px] leading-[1.4] text-[#7e847f]">Chrome sẽ báo số từ đến hạn và mở sidebar khi bạn nhấn thông báo.</small></span></label>
            <label className="m-0 grid gap-1 text-[8px] font-bold text-[#6d756f]">Thời gian<input className="h-9 w-full rounded-[9px] border border-[#cec8b9] bg-white px-2 text-[11px] text-ink outline-none focus:border-[#397154] disabled:cursor-not-allowed disabled:opacity-55" type="time" value={draftDailyReminderTime} disabled={loading || saving || !draftDailyReminderEnabled} onChange={(event) => { setDraftDailyReminderTime(event.target.value || DEFAULT_DAILY_REMINDER_TIME); setMessage(""); }} /></label>
          </div>
          <div className="profile-setting-heading mb-[9px] mt-[14px] flex items-end justify-between gap-2"><strong className="text-[11px] text-[#39483f]">Website hiển thị nút lưu</strong><span className="text-[8px] text-[#92968f]">Áp dụng sau khi lưu cài đặt</span></div>
          <div className="grid gap-[7px]" role="radiogroup" aria-label="Quyền hiển thị theo website">
            {SITE_ACCESS_OPTIONS.map((option) => {
              const selected = draftSiteAccessMode === option.value;
              return <button className={`grid min-h-[50px] grid-cols-[17px_1fr] items-center gap-2 rounded-[9px] border p-2 text-left hover:border-[#9fbbaa]${selected ? " border-brand bg-brand-soft text-brand shadow-[inset_0_0_0_1px_var(--color-brand)]" : " border-[#ded8cb] bg-white/60 text-[#536058]"}`} key={option.value} type="button" role="radio" aria-checked={selected} disabled={loading || saving} onClick={() => { setDraftSiteAccessMode(option.value); setMessage(""); }}><span className={`size-[17px] rounded-full bg-white${selected ? " border-[5px] border-brand" : " border-[1.5px] border-[#aaa99f]"}`} aria-hidden="true" /><span><strong className="block text-[9px]">{option.title}</strong><small className="mt-0.5 block text-[8px] leading-[1.35] text-[#7e847f]">{option.description}</small></span></button>;
            })}
          </div>
          {draftSiteAccessMode !== "all" ? <label className="mt-2.5 mb-0 grid gap-1.5 text-[10px] font-bold text-[#536058]">Danh sách domain<textarea className="min-h-[76px] resize-y rounded-[9px] border border-[#cec8b9] bg-white px-[9px] py-2 text-[10px] leading-relaxed outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" value={draftSiteList} onChange={(event) => { setDraftSiteList(event.target.value); setMessage(""); }} placeholder={"example.com\nnews.ycombinator.com"} /><small className="text-[8px] leading-[1.4] font-medium text-[#8a908b]">Mỗi dòng một domain. Subdomain cũng được áp dụng tự động.</small></label> : null}
          {message ? <p className={`${message.startsWith("Đã cập nhật") ? "profile-success bg-[#e5f2e9] text-brand" : "profile-error bg-[#fee9e5] text-[#9b422f]"} mt-[9px] rounded-lg px-[9px] py-2 text-[9px] leading-[1.4]`} role={message.startsWith("Đã cập nhật") ? "status" : "alert"}>{message}</p> : null}
          <button className={`profile-save mt-2.5 min-h-[38px] w-full rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark disabled:opacity-60${profileBusy ? " disabled:cursor-wait" : " disabled:cursor-default"}`} type="button" aria-busy={profileBusy} disabled={profileBusy || !hasUnsavedChanges} onClick={() => void saveProfile()}>{loading ? "Đang tải cài đặt…" : saving ? "Đang lưu…" : "Lưu cài đặt"}</button>
        </div>
      ) : null}
    </section>
  );
}
