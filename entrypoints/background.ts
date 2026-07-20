import { isSupabaseConfigured } from "../lib/supabase";
import { getCurrentProfileSettings, PROFILE_CACHE_KEY } from "../lib/profile-service";
import { DAILY_REMINDER_ALARM, DAILY_REMINDER_NOTIFICATION, openReminderSidePanel, showDailyReminder, syncDailyReminderAlarm } from "../lib/daily-reminder";
import { createVocabulary, deleteVocabulary } from "../lib/vocabulary-service";
import { lookupWord } from "../lib/word-lookup";
import type { VocabularyAddedMessage, VocabularyDeletedMessage } from "../types/messages";

const ENGLISH_WORD_PATTERN = /^[a-z]+(?:['’-][a-z]+)*$/i;

interface AddSelectedWordMessage {
  type: "ADD_SELECTED_WORD";
  word: string;
  sourceUrl?: string;
  sourceTitle?: string;
  sourceDomain?: string;
  contextSentence?: string;
}

interface AddSelectedWordResult {
  ok: boolean;
  message: string;
  vocabulary?: { id: string; word: string; meaning: string; phonetic: string | null };
}

interface UndoAddedWordMessage {
  type: "UNDO_ADDED_WORD";
  vocabularyId: string;
}

interface UndoAddedWordResult {
  ok: boolean;
  message: string;
}

type BackgroundMessage = AddSelectedWordMessage | UndoAddedWordMessage;

async function addSelectedWord(message: AddSelectedWordMessage): Promise<AddSelectedWordResult> {
  const word = message.word.trim().toLocaleLowerCase("en");
  if (!ENGLISH_WORD_PATTERN.test(word)) {
    return { ok: false, message: "Hãy chỉ chọn một từ tiếng Anh." };
  }
  if (!isSupabaseConfigured) {
    return { ok: false, message: "Extension chưa được cấu hình Supabase." };
  }

  try {
    const settings = await getCurrentProfileSettings();
    const details = await lookupWord(
      word,
      message.contextSentence ?? "",
      settings.translationMode,
      settings.pronunciationAccent,
    );
    const vocabulary = await createVocabulary({
      word,
      meaning: details.meaning,
      phonetic: details.phonetic ?? undefined,
      audio_url: details.audioUrl ?? undefined,
      audio_accent: details.audioAccent ?? undefined,
      example: details.example ?? undefined,
      context_sentence: message.contextSentence,
      source_url: message.sourceUrl,
      source_title: message.sourceTitle,
      source_domain: message.sourceDomain,
    });

    const vocabularyAddedMessage: VocabularyAddedMessage = {
      type: "VOCABULARY_ADDED",
      vocabulary,
    };
    void chrome.runtime.sendMessage(vocabularyAddedMessage).catch(() => undefined);

    return {
      ok: true,
      message: `Đã lưu “${vocabulary.word}” — ${vocabulary.meaning}`,
      vocabulary: {
        id: vocabulary.id,
        word: vocabulary.word,
        meaning: vocabulary.meaning,
        phonetic: vocabulary.phonetic,
      },
    };
  } catch (error) {
    const duplicate =
      typeof error === "object" && error !== null && "code" in error && error.code === "23505";
    if (duplicate) return { ok: false, message: `Từ “${word}” đã có trong từ điển.` };

    const messageText = error instanceof Error ? error.message : "Không thể lưu từ. Vui lòng thử lại.";
    const unauthenticated = messageText.toLocaleLowerCase().includes("auth") || messageText.includes("đăng nhập");
    return {
      ok: false,
      message: unauthenticated ? "Hãy đăng nhập trong Side Panel trước khi thêm từ." : messageText,
    };
  }
}

async function undoAddedWord(message: UndoAddedWordMessage): Promise<UndoAddedWordResult> {
  try {
    await deleteVocabulary(message.vocabularyId);
    const vocabularyDeletedMessage: VocabularyDeletedMessage = {
      type: "VOCABULARY_DELETED",
      vocabularyId: message.vocabularyId,
    };
    void chrome.runtime.sendMessage(vocabularyDeletedMessage).catch(() => undefined);
    return { ok: true, message: "Đã hoàn tác và xóa từ vừa lưu." };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Không thể hoàn tác từ vừa lưu.",
    };
  }
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(() => {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    void syncDailyReminderAlarm();
  });

  chrome.runtime.onStartup.addListener(() => {
    void syncDailyReminderAlarm();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes[PROFILE_CACHE_KEY]) void syncDailyReminderAlarm();
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === DAILY_REMINDER_ALARM) void showDailyReminder();
  });

  chrome.notifications.onClicked.addListener((notificationId) => {
    if (notificationId === DAILY_REMINDER_NOTIFICATION) void openReminderSidePanel();
  });

  chrome.commands.onCommand.addListener((command) => {
    if (command !== "open-side-panel") return;
    void chrome.windows.getLastFocused().then((lastFocusedWindow) => {
      if (lastFocusedWindow.id !== undefined) {
        return chrome.sidePanel.open({ windowId: lastFocusedWindow.id });
      }
      return undefined;
    });
  });

  chrome.runtime.onMessage.addListener(
    (message: BackgroundMessage, _sender, sendResponse: (result: AddSelectedWordResult | UndoAddedWordResult) => void) => {
      if (message.type === "ADD_SELECTED_WORD") {
        void addSelectedWord(message).then(sendResponse);
        return true;
      }
      if (message.type === "UNDO_ADDED_WORD") {
        void undoAddedWord(message).then(sendResponse);
        return true;
      }
      return false;
    },
  );

  void syncDailyReminderAlarm();
});
