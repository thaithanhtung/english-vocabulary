export type TranslationMode = "contextual_ai" | "free_vi" | "english_dictionary";
export type PronunciationAccent = "en-US" | "en-GB";
export type PronunciationSource = "audio_url" | "web_speech";
export type UiStyle = "classic" | "liquid_glass";
export type ColorPalette = "forest" | "ocean" | "sunset" | "violet";
export type ColorScheme = "light" | "dark" | "system";
export type SiteAccessMode = "all" | "include" | "exclude";

export interface UserProfileSettings {
  userId: string;
  translationMode: TranslationMode;
  pronunciationAccent: PronunciationAccent;
  pronunciationSource: PronunciationSource;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string;
  uiStyle: UiStyle;
  colorPalette: ColorPalette;
  colorScheme: ColorScheme;
  siteAccessMode: SiteAccessMode;
  siteList: string[];
}
