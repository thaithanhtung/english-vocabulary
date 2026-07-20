import { PROFILE_CACHE_KEY } from "./profile-service";
import { countDueVocabularies } from "./vocabulary-service";
import type { UserProfileSettings } from "../types/profile";

export const DAILY_REMINDER_ALARM = "english-vocabulary-daily-reminder";
export const DAILY_REMINDER_NOTIFICATION = "english-vocabulary-review-due";

function getNextReminderTime(time: string, now = new Date()): number {
  const [hour, minute] = time.split(":").map(Number);
  const scheduled = new Date(now);
  scheduled.setHours(hour, minute, 0, 0);
  if (scheduled.getTime() <= now.getTime()) scheduled.setDate(scheduled.getDate() + 1);
  return scheduled.getTime();
}

async function getCachedReminderSettings(): Promise<Pick<UserProfileSettings, "dailyReminderEnabled" | "dailyReminderTime"> | null> {
  const stored = await chrome.storage.local.get(PROFILE_CACHE_KEY);
  const settings = stored[PROFILE_CACHE_KEY] as Partial<UserProfileSettings> | undefined;
  if (!settings || typeof settings.dailyReminderEnabled !== "boolean") return null;
  return {
    dailyReminderEnabled: settings.dailyReminderEnabled,
    dailyReminderTime: typeof settings.dailyReminderTime === "string" ? settings.dailyReminderTime : "20:00",
  };
}

export async function syncDailyReminderAlarm(): Promise<void> {
  const settings = await getCachedReminderSettings();
  await chrome.alarms.clear(DAILY_REMINDER_ALARM);
  if (!settings?.dailyReminderEnabled) return;
  await chrome.alarms.create(DAILY_REMINDER_ALARM, {
    when: getNextReminderTime(settings.dailyReminderTime),
  });
}

export async function showDailyReminder(): Promise<void> {
  await syncDailyReminderAlarm();
  let dueCount: number | null = null;
  try {
    dueCount = await countDueVocabularies();
  } catch {
    // The reminder remains useful while offline or before the auth session is restored.
  }

  const message = dueCount === null
    ? "Mở sổ từ vựng để tiếp tục nhịp học hôm nay."
    : dueCount > 0
      ? `Bạn có ${dueCount} từ đang đến hạn ôn. Nhấn để bắt đầu.`
      : "Hôm nay không có từ đến hạn. Bạn có thể luyện một phiên quiz ngắn.";

  await chrome.notifications.create(DAILY_REMINDER_NOTIFICATION, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("icon-128.png"),
    title: "Đến giờ học từ vựng",
    message,
    priority: 1,
  });
}

export async function openReminderSidePanel(): Promise<void> {
  const lastFocusedWindow = await chrome.windows.getLastFocused();
  if (lastFocusedWindow.id !== undefined) {
    await chrome.sidePanel.open({ windowId: lastFocusedWindow.id });
  }
  await chrome.notifications.clear(DAILY_REMINDER_NOTIFICATION);
}
