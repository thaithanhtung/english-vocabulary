import type { ReviewRating } from "./vocabulary";

export type LearningActivityType = "review" | "quiz";
export type QuizMode = "word-meaning" | "meaning-word" | "listening" | "multiple-choice" | "fill-blank";

export interface LearningActivityInput {
  vocabularyId: string;
  word: string;
  activityType: LearningActivityType;
  isCorrect: boolean;
  reviewRating?: ReviewRating;
  quizMode?: QuizMode;
  submittedAnswer?: string;
  expectedAnswer?: string;
}

export interface LearningHistoryItem {
  id: string;
  vocabulary_id: string | null;
  word: string;
  activity_type: LearningActivityType;
  review_rating: ReviewRating | null;
  quiz_mode: QuizMode | null;
  is_correct: boolean;
  submitted_answer: string | null;
  expected_answer: string | null;
  answered_at: string;
  activity_date: string;
}

export interface DailyLearningProgress {
  activity_date: string;
  attempt_count: number;
  correct_count: number;
  review_count: number;
  quiz_count: number;
}

export interface LearningDashboardSnapshot {
  dailyGoal: number;
  todayAttempts: number;
  todayCorrect: number;
  currentStreak: number;
  bestStreak: number;
  accuracy30Days: number;
  attempts30Days: number;
  lastSevenDays: DailyLearningProgress[];
  recentHistory: LearningHistoryItem[];
}
