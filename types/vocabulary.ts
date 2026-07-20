export type VocabularyStatus = "new" | "learning" | "mastered";
export type ReviewRating = "again" | "hard" | "good" | "easy";
export type ReviewAlgorithm = "legacy" | "fsrs";

export interface VocabularyCollection {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface VocabularyTagSummary {
  tag: string;
  word_count: number;
}

export interface Vocabulary {
  id: string;
  user_id: string;
  word: string;
  meaning: string;
  phonetic: string | null;
  audio_url: string | null;
  audio_accent: string | null;
  example: string | null;
  context_sentence: string | null;
  source_url: string | null;
  source_title: string | null;
  source_domain: string | null;
  notes: string | null;
  tags: string[];
  collection_id: string | null;
  collection: Pick<VocabularyCollection, "id" | "name"> | null;
  status: VocabularyStatus;
  review_count: number;
  review_interval_days: number;
  ease_factor: number;
  review_algorithm: ReviewAlgorithm;
  fsrs_stability: number | null;
  fsrs_difficulty: number | null;
  fsrs_state: number;
  fsrs_learning_steps: number;
  fsrs_lapses: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VocabularyInput {
  word: string;
  meaning: string;
  phonetic?: string;
  audio_url?: string;
  audio_accent?: string;
  example?: string;
  context_sentence?: string;
  source_url?: string;
  source_title?: string;
  source_domain?: string;
  notes?: string;
  tags?: string[];
  collection_id?: string | null;
}

export interface VocabularyEditInput {
  word: string;
  meaning: string;
  phonetic?: string;
  example?: string;
  context_sentence?: string;
  notes?: string;
  tags: string[];
  collection_id: string | null;
}
