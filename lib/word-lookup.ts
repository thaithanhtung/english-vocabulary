import { supabase } from "./supabase";
import type { PronunciationAccent, TranslationMode } from "../types/profile";

export interface WordDetails {
  meaning: string;
  phonetic: string | null;
  audioUrl: string | null;
  audioAccent: PronunciationAccent | null;
  example: string | null;
}

interface DictionaryEntry {
  phonetic?: string;
  phonetics?: Array<{ text?: string; audio?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{ definition?: string; example?: string }>;
  }>;
}

function normalizeAudioUrl(value?: string): string | null {
  const audioUrl = value?.trim();
  if (!audioUrl) return null;
  if (audioUrl.startsWith("//")) return `https:${audioUrl}`;
  return audioUrl.startsWith("https://") ? audioUrl : null;
}

function inferAudioAccent(audioUrl: string): PronunciationAccent | null {
  const normalized = audioUrl.toLocaleLowerCase("en");
  if (/[-_.](us|american)[-_.]/.test(normalized)) return "en-US";
  if (/[-_.](uk|gb|british)[-_.]/.test(normalized)) return "en-GB";
  return null;
}

function selectAudio(
  entry: DictionaryEntry | null,
  preferredAccent: PronunciationAccent,
): { url: string | null; accent: PronunciationAccent | null } {
  const candidates = (entry?.phonetics ?? []).flatMap((item) => {
    const url = normalizeAudioUrl(item.audio);
    return url ? [{ url, accent: inferAudioAccent(url) }] : [];
  });
  const preferred = candidates.find((item) => item.accent === preferredAccent);
  const selected = preferred ?? candidates[0];
  return selected ?? { url: null, accent: null };
}

interface EdgeTranslationResponse {
  meaning?: string;
  error?: string;
}

async function lookupDictionary(word: string): Promise<DictionaryEntry | null> {
  const response = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Không lấy được phiên âm từ từ điển.");

  const entries = (await response.json()) as DictionaryEntry[];
  const primaryEntry = entries[0];
  if (!primaryEntry) return null;
  return {
    ...primaryEntry,
    phonetics: entries.flatMap((entry) => entry.phonetics ?? []),
  };
}

async function getFunctionErrorMessage(error: unknown): Promise<string> {
  if (typeof error === "object" && error !== null && "context" in error) {
    const context = error.context;
    if (context instanceof Response) {
      try {
        const payload = await context.json() as EdgeTranslationResponse;
        if (payload.error) return payload.error;
      } catch {
        // Response body không phải JSON, dùng message mặc định bên dưới.
      }
    }
  }
  return error instanceof Error ? error.message : "Không dịch được nghĩa tiếng Việt.";
}

async function translateToVietnamese(word: string, context: string, useAI: boolean): Promise<string> {
  const { data, error } = await supabase.functions.invoke<EdgeTranslationResponse>("translate-word", {
    body: { word, context, useAI },
  });
  if (error) throw new Error(await getFunctionErrorMessage(error));
  const meaning = data?.meaning?.trim();
  if (!meaning) throw new Error(data?.error || "Edge Function không trả về nghĩa tiếng Việt.");
  return meaning;
}

export async function lookupWord(
  word: string,
  context = "",
  translationMode: TranslationMode = "free_vi",
  pronunciationAccent: PronunciationAccent = "en-US",
): Promise<WordDetails> {
  const dictionaryPromise = lookupDictionary(word);
  let entry: DictionaryEntry | null;
  let meaning: string;

  if (translationMode === "english_dictionary") {
    entry = await dictionaryPromise;
    const firstMeaning = entry?.meanings?.find((item) =>
      item.definitions?.some((definition) => definition.definition?.trim()),
    );
    const definition = firstMeaning?.definitions?.find((item) => item.definition?.trim())?.definition?.trim();
    if (!definition) throw new Error("Dictionary API không tìm thấy định nghĩa tiếng Anh cho từ này.");
    meaning = `${firstMeaning?.partOfSpeech ? `(${firstMeaning.partOfSpeech}) ` : ""}${definition}`.slice(0, 500);
  } else {
    [entry, meaning] = await Promise.all([
      dictionaryPromise.catch(() => null),
      translateToVietnamese(word, translationMode === "contextual_ai" ? context : "", translationMode === "contextual_ai"),
    ]);
  }

  const phonetic =
    entry?.phonetic?.trim() || entry?.phonetics?.find((item) => item.text?.trim())?.text?.trim() || null;
  const example = entry?.meanings
    ?.flatMap((item) => item.definitions ?? [])
    .find((definition) => definition.example?.trim())
    ?.example?.trim() ?? null;
  const audio = selectAudio(entry, pronunciationAccent);

  return { meaning, phonetic, audioUrl: audio.url, audioAccent: audio.accent, example };
}
