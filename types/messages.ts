import type { Vocabulary } from "./vocabulary";

export interface VocabularyAddedMessage {
  type: "VOCABULARY_ADDED";
  vocabulary: Vocabulary;
}

export interface VocabularyDeletedMessage {
  type: "VOCABULARY_DELETED";
  vocabularyId: string;
}

export type VocabularyChangedMessage = VocabularyAddedMessage | VocabularyDeletedMessage;
