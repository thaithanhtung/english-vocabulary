import { supabase } from "./supabase";
import type {
  Vocabulary,
  VocabularyEditInput,
  VocabularyInput,
  ReviewRating,
  VocabularyStatus,
  VocabularyCollection,
  VocabularyTagSummary,
} from "../types/vocabulary";

const VOCABULARY_COLUMNS =
  "id,user_id,word,meaning,phonetic,audio_url,audio_accent,example,context_sentence,source_url,source_title,source_domain,notes,tags,collection_id,collection:vocabulary_collections(id,name),status,review_count,review_interval_days,ease_factor,review_algorithm,fsrs_stability,fsrs_difficulty,fsrs_state,fsrs_learning_steps,fsrs_lapses,next_review_at,last_reviewed_at,created_at,updated_at";
const FSRS_MIN_REVIEWS = 3;

export interface VocabularyStatisticsSnapshot {
  total: number;
  newCount: number;
  learningCount: number;
  masteredCount: number;
  recentCreatedAt: string[];
}

export interface VocabularyPage {
  items: Vocabulary[];
  total: number;
}

export interface VocabularyQuery {
  search?: string;
  status?: "all" | VocabularyStatus;
  tag?: string;
  collectionId?: string;
}

export interface ReviewQueue {
  items: Vocabulary[];
  total: number;
}

function sanitizePostgrestSearch(value: string): string {
  return value
    .trim()
    .replace(/[,().:%_*"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 100);
}

function normalizeTags(tags: string[] = []): string[] {
  return Array.from(new Set(tags
    .map((tag) => tag.trim().replace(/^#+/, "").replace(/\s+/g, " ").slice(0, 30))
    .filter(Boolean)))
    .slice(0, 12);
}

function toVocabulary(value: unknown): Vocabulary {
  const item = value as Omit<Vocabulary, "collection" | "tags"> & {
    collection?: Vocabulary["collection"] | Array<NonNullable<Vocabulary["collection"]>>;
    tags?: string[] | null;
  };
  return {
    ...item,
    tags: item.tags ?? [],
    collection: Array.isArray(item.collection) ? item.collection[0] ?? null : item.collection ?? null,
  };
}

export async function listVocabulariesPage(
  offset: number,
  limit: number,
  filters: VocabularyQuery = {},
): Promise<VocabularyPage> {
  let query = supabase
    .from("vocabularies")
    .select(VOCABULARY_COLUMNS, { count: "exact" });

  if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.tag) query = query.contains("tags", [filters.tag]);
  if (filters.collectionId) query = query.eq("collection_id", filters.collectionId);

  const search = sanitizePostgrestSearch(filters.search ?? "");
  if (search) {
    const pattern = `%${search}%`;
    query = query.or(
      `word.ilike.${pattern},meaning.ilike.${pattern},phonetic.ilike.${pattern},example.ilike.${pattern},context_sentence.ilike.${pattern},notes.ilike.${pattern}`,
    );
  }

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw error;
  return { items: (data ?? []).map(toVocabulary), total: count ?? 0 };
}

export async function listVocabularyCollections(): Promise<VocabularyCollection[]> {
  const { data, error } = await supabase
    .from("vocabulary_collections")
    .select("id,user_id,name,created_at,updated_at")
    .order("name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as VocabularyCollection[];
}

export async function createVocabularyCollection(name: string): Promise<VocabularyCollection> {
  const normalizedName = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!normalizedName) throw new Error("Hãy nhập tên collection.");
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw authError ?? new Error("Bạn chưa đăng nhập.");
  const { data, error } = await supabase
    .from("vocabulary_collections")
    .insert({ user_id: authData.user.id, name: normalizedName })
    .select("id,user_id,name,created_at,updated_at")
    .single();
  if (error) throw error;
  return data as VocabularyCollection;
}

export async function deleteVocabularyCollection(id: string): Promise<void> {
  const { error } = await supabase.from("vocabulary_collections").delete().eq("id", id);
  if (error) throw error;
}

export async function listVocabularyTags(): Promise<VocabularyTagSummary[]> {
  const { data, error } = await supabase.rpc("list_user_vocabulary_tags");
  if (error) throw error;
  return (data ?? []).map((item: { tag: string; word_count: number | string }) => ({
    tag: item.tag,
    word_count: Number(item.word_count),
  }));
}

export async function getVocabularyStatistics(): Promise<VocabularyStatisticsSnapshot> {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 6);

  const [total, newWords, learning, mastered, recent] = await Promise.all([
    supabase.from("vocabularies").select("id", { count: "exact", head: true }),
    supabase.from("vocabularies").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("vocabularies").select("id", { count: "exact", head: true }).eq("status", "learning"),
    supabase.from("vocabularies").select("id", { count: "exact", head: true }).eq("status", "mastered"),
    supabase.from("vocabularies").select("created_at").gte("created_at", since.toISOString()),
  ]);

  const error = total.error ?? newWords.error ?? learning.error ?? mastered.error ?? recent.error;
  if (error) throw error;

  return {
    total: total.count ?? 0,
    newCount: newWords.count ?? 0,
    learningCount: learning.count ?? 0,
    masteredCount: mastered.count ?? 0,
    recentCreatedAt: (recent.data ?? []).map((item) => item.created_at),
  };
}

export async function listDueVocabularies(limit = 20): Promise<ReviewQueue> {
  const { data, error, count } = await supabase
    .from("vocabularies")
    .select(VOCABULARY_COLUMNS, { count: "exact" })
    .lte("next_review_at", new Date().toISOString())
    .order("next_review_at", { ascending: true })
    .range(0, limit - 1);

  if (error) throw error;
  return { items: (data ?? []).map(toVocabulary), total: count ?? 0 };
}

export async function countDueVocabularies(): Promise<number> {
  const { count, error } = await supabase
    .from("vocabularies")
    .select("id", { count: "exact", head: true })
    .lte("next_review_at", new Date().toISOString());
  if (error) throw error;
  return count ?? 0;
}

export async function listQuizVocabularies(limit = 60): Promise<Vocabulary[]> {
  const { data, error } = await supabase
    .from("vocabularies")
    .select(VOCABULARY_COLUMNS)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []).map(toVocabulary);
}

export async function reviewVocabulary(
  vocabulary: Vocabulary,
  rating: ReviewRating,
): Promise<Vocabulary> {
  const now = new Date();
  if (vocabulary.review_algorithm === "fsrs" || vocabulary.review_count + 1 >= FSRS_MIN_REVIEWS) {
    const { calculateFsrsReview } = await import("./fsrs-scheduler");
    const fsrsReview = calculateFsrsReview(vocabulary, rating, now);
    const { data, error } = await supabase
      .from("vocabularies")
      .update({
        ...fsrsReview,
        review_count: vocabulary.review_count + 1,
        last_reviewed_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq("id", vocabulary.id)
      .select(VOCABULARY_COLUMNS)
      .single();
    if (error) throw error;
    return toVocabulary(data);
  }

  const nextReviewAt = new Date(now);
  const previousInterval = vocabulary.review_interval_days;
  let intervalDays = previousInterval;
  let easeFactor = Number(vocabulary.ease_factor);
  let status: VocabularyStatus = "learning";

  if (rating === "again") {
    intervalDays = 0;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    nextReviewAt.setMinutes(nextReviewAt.getMinutes() + 10);
  } else if (rating === "hard") {
    intervalDays = Math.max(1, Math.round((previousInterval || 1) * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.15);
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  } else if (rating === "good") {
    intervalDays = previousInterval === 0 ? 1 : previousInterval === 1 ? 3 : Math.round(previousInterval * easeFactor);
    status = intervalDays >= 7 ? "mastered" : "learning";
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  } else {
    intervalDays = previousInterval === 0 ? 4 : Math.round(previousInterval * easeFactor * 1.3);
    easeFactor = Math.min(4, easeFactor + 0.15);
    status = "mastered";
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  }

  intervalDays = Math.min(intervalDays, 3650);
  if (rating !== "again") {
    nextReviewAt.setTime(now.getTime());
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  }
  const { data, error } = await supabase
    .from("vocabularies")
    .update({
      status,
      review_count: vocabulary.review_count + 1,
      review_interval_days: intervalDays,
      ease_factor: Number(easeFactor.toFixed(2)),
      next_review_at: nextReviewAt.toISOString(),
      last_reviewed_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq("id", vocabulary.id)
    .select(VOCABULARY_COLUMNS)
    .single();

  if (error) throw error;
  return toVocabulary(data);
}

export async function createVocabulary(input: VocabularyInput): Promise<Vocabulary> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw authError ?? new Error("Bạn chưa đăng nhập.");

  const { data, error } = await supabase
    .from("vocabularies")
    .insert({
      user_id: authData.user.id,
      word: input.word.trim(),
      meaning: input.meaning.trim(),
      phonetic: input.phonetic?.trim() || null,
      audio_url: input.audio_url?.trim() || null,
      audio_accent: input.audio_accent?.trim() || null,
      example: input.example?.trim() || null,
      context_sentence: input.context_sentence?.trim() || null,
      source_url: input.source_url || null,
      source_title: input.source_title?.trim() || null,
      source_domain: input.source_domain?.trim() || null,
      notes: input.notes?.trim() || null,
      tags: normalizeTags(input.tags),
      collection_id: input.collection_id || null,
    })
    .select(VOCABULARY_COLUMNS)
    .single();

  if (error) throw error;
  return toVocabulary(data);
}

export async function updateVocabulary(
  id: string,
  input: VocabularyEditInput,
): Promise<Vocabulary> {
  const { data, error } = await supabase
    .from("vocabularies")
    .update({
      word: input.word.trim(),
      meaning: input.meaning.trim(),
      phonetic: input.phonetic?.trim() || null,
      example: input.example?.trim() || null,
      context_sentence: input.context_sentence?.trim() || null,
      notes: input.notes?.trim() || null,
      tags: normalizeTags(input.tags),
      collection_id: input.collection_id || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(VOCABULARY_COLUMNS)
    .single();

  if (error) throw error;
  return toVocabulary(data);
}

export async function updateVocabularyStatus(
  id: string,
  status: VocabularyStatus,
): Promise<void> {
  const { error } = await supabase
    .from("vocabularies")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw error;
}

export async function deleteVocabulary(id: string): Promise<void> {
  const { error } = await supabase.from("vocabularies").delete().eq("id", id);
  if (error) throw error;
}
