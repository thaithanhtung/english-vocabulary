import { supabase } from "./supabase";
import type {
  DailyLearningProgress,
  LearningActivityInput,
  LearningDashboardSnapshot,
  LearningHistoryItem,
} from "../types/learning";

const DEFAULT_DAILY_GOAL = 10;
const HISTORY_DAYS = 366;

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addLocalDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function calculateStreaks(progress: DailyLearningProgress[], now: Date): { current: number; best: number } {
  const activeDates = new Set(progress.filter((day) => day.attempt_count > 0).map((day) => day.activity_date));
  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!activeDates.has(toLocalDateKey(cursor))) cursor = addLocalDays(cursor, -1);

  let current = 0;
  while (activeDates.has(toLocalDateKey(cursor))) {
    current += 1;
    cursor = addLocalDays(cursor, -1);
  }

  const sortedDates = [...activeDates].sort();
  let best = 0;
  let running = 0;
  let previous: string | null = null;
  for (const dateKey of sortedDates) {
    if (!previous) running = 1;
    else {
      const previousDate = new Date(`${previous}T12:00:00`);
      running = toLocalDateKey(addLocalDays(previousDate, 1)) === dateKey ? running + 1 : 1;
    }
    best = Math.max(best, running);
    previous = dateKey;
  }
  return { current, best };
}

export async function recordLearningActivity(input: LearningActivityInput): Promise<void> {
  const { error } = await supabase.rpc("record_learning_activity", {
    p_vocabulary_id: input.vocabularyId,
    p_word: input.word.trim(),
    p_activity_type: input.activityType,
    p_is_correct: input.isCorrect,
    p_activity_date: toLocalDateKey(new Date()),
    p_review_rating: input.reviewRating ?? null,
    p_quiz_mode: input.quizMode ?? null,
    p_submitted_answer: input.submittedAnswer?.trim() || null,
    p_expected_answer: input.expectedAnswer?.trim() || null,
  });
  if (error) throw error;
}

export async function getLearningDashboard(): Promise<LearningDashboardSnapshot> {
  const now = new Date();
  const historyStart = addLocalDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -(HISTORY_DAYS - 1));
  const [progressResult, historyResult, goalResult] = await Promise.all([
    supabase
      .from("daily_learning_progress")
      .select("activity_date,attempt_count,correct_count,review_count,quiz_count")
      .gte("activity_date", toLocalDateKey(historyStart))
      .order("activity_date", { ascending: true }),
    supabase
      .from("review_history")
      .select("id,vocabulary_id,word,activity_type,review_rating,quiz_mode,is_correct,submitted_answer,expected_answer,answered_at,activity_date")
      .order("answered_at", { ascending: false })
      .limit(8),
    supabase.from("learning_goals").select("daily_target").maybeSingle(),
  ]);

  const error = progressResult.error ?? historyResult.error ?? goalResult.error;
  if (error) throw error;

  const progress = (progressResult.data ?? []) as DailyLearningProgress[];
  const progressMap = new Map(progress.map((day) => [day.activity_date, day]));
  const todayKey = toLocalDateKey(now);
  const today = progressMap.get(todayKey);
  const monthStartKey = toLocalDateKey(addLocalDays(now, -29));
  let attempts30Days = 0;
  let correct30Days = 0;
  for (const day of progress) {
    if (day.activity_date < monthStartKey) continue;
    attempts30Days += day.attempt_count;
    correct30Days += day.correct_count;
  }

  const lastSevenDays: DailyLearningProgress[] = [];
  for (let dayOffset = -6; dayOffset <= 0; dayOffset += 1) {
    const activityDate = toLocalDateKey(addLocalDays(now, dayOffset));
    lastSevenDays.push(progressMap.get(activityDate) ?? {
      activity_date: activityDate,
      attempt_count: 0,
      correct_count: 0,
      review_count: 0,
      quiz_count: 0,
    });
  }

  const streaks = calculateStreaks(progress, now);
  return {
    dailyGoal: goalResult.data?.daily_target ?? DEFAULT_DAILY_GOAL,
    todayAttempts: today?.attempt_count ?? 0,
    todayCorrect: today?.correct_count ?? 0,
    currentStreak: streaks.current,
    bestStreak: streaks.best,
    accuracy30Days: attempts30Days === 0 ? 0 : Math.round((correct30Days / attempts30Days) * 100),
    attempts30Days,
    lastSevenDays,
    recentHistory: (historyResult.data ?? []) as LearningHistoryItem[],
  };
}

export async function updateDailyGoal(dailyTarget: number): Promise<void> {
  const target = Math.max(1, Math.min(200, Math.round(dailyTarget)));
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw authError ?? new Error("Bạn chưa đăng nhập.");

  const { error } = await supabase.from("learning_goals").upsert({
    user_id: authData.user.id,
    daily_target: target,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
