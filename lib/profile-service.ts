import { supabase } from "./supabase";
import type { ColorPalette, ColorScheme, PronunciationAccent, PronunciationSource, SiteAccessMode, TranslationMode, UiStyle, UserProfileSettings } from "../types/profile";

export const PROFILE_CACHE_KEY = "english-vocabulary-profile-settings";
export const DEFAULT_TRANSLATION_MODE: TranslationMode = "free_vi";
export const DEFAULT_PRONUNCIATION_ACCENT: PronunciationAccent = "en-US";
export const DEFAULT_PRONUNCIATION_SOURCE: PronunciationSource = "audio_url";
export const DEFAULT_DAILY_REMINDER_ENABLED = false;
export const DEFAULT_DAILY_REMINDER_TIME = "20:00";
export const DEFAULT_UI_STYLE: UiStyle = "classic";
export const DEFAULT_COLOR_PALETTE: ColorPalette = "forest";
export const DEFAULT_COLOR_SCHEME: ColorScheme = "light";
export const DEFAULT_SITE_ACCESS_MODE: SiteAccessMode = "all";

function isTranslationMode(value: unknown): value is TranslationMode {
  return value === "contextual_ai" || value === "free_vi" || value === "english_dictionary";
}

function isPronunciationAccent(value: unknown): value is PronunciationAccent {
  return value === "en-US" || value === "en-GB";
}

function isPronunciationSource(value: unknown): value is PronunciationSource {
  return value === "audio_url" || value === "web_speech";
}

function isUiStyle(value: unknown): value is UiStyle {
  return value === "classic" || value === "liquid_glass";
}

function isColorPalette(value: unknown): value is ColorPalette {
  return value === "forest" || value === "ocean" || value === "sunset" || value === "violet";
}

function isColorScheme(value: unknown): value is ColorScheme {
  return value === "light" || value === "dark" || value === "system";
}

function isSiteAccessMode(value: unknown): value is SiteAccessMode {
  return value === "all" || value === "include" || value === "exclude";
}

function normalizeSiteList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim().toLocaleLowerCase("en"))
    .filter(Boolean)))
    .slice(0, 100);
}

function normalizeReminderTime(value: unknown): string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? value
    : DEFAULT_DAILY_REMINDER_TIME;
}

async function cacheProfile(settings: UserProfileSettings): Promise<void> {
  await chrome.storage.local.set({ [PROFILE_CACHE_KEY]: settings });
}

export async function getProfileSettings(): Promise<UserProfileSettings> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw authError ?? new Error("Bạn chưa đăng nhập.");

  const { data, error } = await supabase
    .from("user_profiles")
    .select("translation_mode,pronunciation_accent,pronunciation_source,daily_reminder_enabled,daily_reminder_time,ui_style,color_palette,color_scheme,site_access_mode,site_list")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (error) throw error;

  const settings: UserProfileSettings = {
    userId: authData.user.id,
    translationMode: isTranslationMode(data?.translation_mode)
      ? data.translation_mode
      : DEFAULT_TRANSLATION_MODE,
    pronunciationAccent: isPronunciationAccent(data?.pronunciation_accent)
      ? data.pronunciation_accent
      : DEFAULT_PRONUNCIATION_ACCENT,
    pronunciationSource: isPronunciationSource(data?.pronunciation_source)
      ? data.pronunciation_source
      : DEFAULT_PRONUNCIATION_SOURCE,
    dailyReminderEnabled: data?.daily_reminder_enabled === true,
    dailyReminderTime: normalizeReminderTime(data?.daily_reminder_time),
    uiStyle: isUiStyle(data?.ui_style) ? data.ui_style : DEFAULT_UI_STYLE,
    colorPalette: isColorPalette(data?.color_palette) ? data.color_palette : DEFAULT_COLOR_PALETTE,
    colorScheme: isColorScheme(data?.color_scheme) ? data.color_scheme : DEFAULT_COLOR_SCHEME,
    siteAccessMode: isSiteAccessMode(data?.site_access_mode) ? data.site_access_mode : DEFAULT_SITE_ACCESS_MODE,
    siteList: normalizeSiteList(data?.site_list),
  };
  await cacheProfile(settings);
  return settings;
}

export async function updateProfileSettings(
  translationMode: TranslationMode,
  pronunciationAccent: PronunciationAccent,
  pronunciationSource: PronunciationSource,
  dailyReminderEnabled: boolean,
  dailyReminderTime: string,
  uiStyle: UiStyle,
  colorPalette: ColorPalette,
  colorScheme: ColorScheme,
  siteAccessMode: SiteAccessMode,
  siteList: string[],
): Promise<UserProfileSettings> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw authError ?? new Error("Bạn chưa đăng nhập.");

  const { error } = await supabase.from("user_profiles").upsert({
    user_id: authData.user.id,
    translation_mode: translationMode,
    pronunciation_accent: pronunciationAccent,
    pronunciation_source: pronunciationSource,
    daily_reminder_enabled: dailyReminderEnabled,
    daily_reminder_time: normalizeReminderTime(dailyReminderTime),
    ui_style: uiStyle,
    color_palette: colorPalette,
    color_scheme: colorScheme,
    site_access_mode: siteAccessMode,
    site_list: normalizeSiteList(siteList),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;

  const settings = {
    userId: authData.user.id,
    translationMode,
    pronunciationAccent,
    pronunciationSource,
    dailyReminderEnabled,
    dailyReminderTime: normalizeReminderTime(dailyReminderTime),
    uiStyle,
    colorPalette,
    colorScheme,
    siteAccessMode,
    siteList: normalizeSiteList(siteList),
  };
  await cacheProfile(settings);
  return settings;
}

export async function getCurrentTranslationMode(): Promise<TranslationMode> {
  return (await getCurrentProfileSettings()).translationMode;
}

export async function getCurrentProfileSettings(): Promise<UserProfileSettings> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) {
    return {
      userId: "",
      translationMode: DEFAULT_TRANSLATION_MODE,
      pronunciationAccent: DEFAULT_PRONUNCIATION_ACCENT,
      pronunciationSource: DEFAULT_PRONUNCIATION_SOURCE,
      dailyReminderEnabled: DEFAULT_DAILY_REMINDER_ENABLED,
      dailyReminderTime: DEFAULT_DAILY_REMINDER_TIME,
      uiStyle: DEFAULT_UI_STYLE,
      colorPalette: DEFAULT_COLOR_PALETTE,
      colorScheme: DEFAULT_COLOR_SCHEME,
      siteAccessMode: DEFAULT_SITE_ACCESS_MODE,
      siteList: [],
    };
  }

  const stored = await chrome.storage.local.get(PROFILE_CACHE_KEY);
  const cached = stored[PROFILE_CACHE_KEY] as Partial<UserProfileSettings> | undefined;
  if (
    cached?.userId === userId
    && isTranslationMode(cached.translationMode)
    && isPronunciationAccent(cached.pronunciationAccent)
    && isPronunciationSource(cached.pronunciationSource)
    && typeof cached.dailyReminderEnabled === "boolean"
    && normalizeReminderTime(cached.dailyReminderTime) === cached.dailyReminderTime
    && isUiStyle(cached.uiStyle)
    && isColorPalette(cached.colorPalette)
    && isColorScheme(cached.colorScheme)
    && isSiteAccessMode(cached.siteAccessMode)
    && Array.isArray(cached.siteList)
  ) {
    return cached as UserProfileSettings;
  }

  try {
    return await getProfileSettings();
  } catch {
    return {
      userId,
      translationMode: DEFAULT_TRANSLATION_MODE,
      pronunciationAccent: DEFAULT_PRONUNCIATION_ACCENT,
      pronunciationSource: DEFAULT_PRONUNCIATION_SOURCE,
      dailyReminderEnabled: DEFAULT_DAILY_REMINDER_ENABLED,
      dailyReminderTime: DEFAULT_DAILY_REMINDER_TIME,
      uiStyle: DEFAULT_UI_STYLE,
      colorPalette: DEFAULT_COLOR_PALETTE,
      colorScheme: DEFAULT_COLOR_SCHEME,
      siteAccessMode: DEFAULT_SITE_ACCESS_MODE,
      siteList: [],
    };
  }
}
