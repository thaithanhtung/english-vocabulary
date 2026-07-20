import { fsrs, Rating, State } from "ts-fsrs";
import type { Card, Grade } from "ts-fsrs";
import type { ReviewRating, Vocabulary, VocabularyStatus } from "../types/vocabulary";

const FSRS_MAX_INTERVAL_DAYS = 3650;

const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: FSRS_MAX_INTERVAL_DAYS,
  enable_fuzz: true,
  enable_short_term: true,
  learning_steps: ["10m"],
  relearning_steps: ["10m"],
});

const FSRS_RATINGS: Record<ReviewRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function legacyDifficulty(easeFactor: number): number {
  const normalizedEase = clamp(Number(easeFactor) || 2.5, 1.3, 4);
  return Number(clamp(10 - ((normalizedEase - 1.3) / 2.7) * 9, 1, 10).toFixed(4));
}

function toFsrsCard(vocabulary: Vocabulary): Card {
  const hasFsrsState = vocabulary.review_algorithm === "fsrs"
    && vocabulary.fsrs_stability !== null
    && vocabulary.fsrs_difficulty !== null;
  const lastReview = vocabulary.last_reviewed_at ? new Date(vocabulary.last_reviewed_at) : undefined;
  return {
    due: new Date(vocabulary.next_review_at),
    stability: hasFsrsState
      ? Number(vocabulary.fsrs_stability)
      : Math.max(0.1, vocabulary.review_interval_days || 1),
    difficulty: hasFsrsState
      ? Number(vocabulary.fsrs_difficulty)
      : legacyDifficulty(vocabulary.ease_factor),
    elapsed_days: 0,
    scheduled_days: Math.max(0, vocabulary.review_interval_days),
    learning_steps: hasFsrsState ? vocabulary.fsrs_learning_steps : 0,
    reps: vocabulary.review_count,
    lapses: hasFsrsState ? vocabulary.fsrs_lapses : 0,
    state: hasFsrsState ? vocabulary.fsrs_state as State : State.Review,
    ...(lastReview ? { last_review: lastReview } : {}),
  };
}

export function calculateFsrsReview(
  vocabulary: Vocabulary,
  rating: ReviewRating,
  now = new Date(),
): {
  status: VocabularyStatus;
  review_interval_days: number;
  next_review_at: string;
  review_algorithm: "fsrs";
  fsrs_stability: number;
  fsrs_difficulty: number;
  fsrs_state: number;
  fsrs_learning_steps: number;
  fsrs_lapses: number;
} {
  const result = scheduler.next(toFsrsCard(vocabulary), now, FSRS_RATINGS[rating]);
  const intervalDays = Math.min(FSRS_MAX_INTERVAL_DAYS, Math.max(0, result.card.scheduled_days));
  const status: VocabularyStatus = rating === "again"
    ? "learning"
    : intervalDays >= 7
      ? "mastered"
      : "learning";
  return {
    status,
    review_interval_days: intervalDays,
    next_review_at: result.card.due.toISOString(),
    review_algorithm: "fsrs",
    fsrs_stability: Number(result.card.stability.toFixed(6)),
    fsrs_difficulty: Number(result.card.difficulty.toFixed(6)),
    fsrs_state: result.card.state,
    fsrs_learning_steps: result.card.learning_steps,
    fsrs_lapses: result.card.lapses,
  };
}
