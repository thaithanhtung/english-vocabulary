import type { PronunciationAccent, PronunciationSource } from "../types/profile";

interface PronunciationOptions {
  word: string;
  audioUrl?: string | null;
  accent: PronunciationAccent;
  source: PronunciationSource;
  onStart: () => void;
  onEnd: () => void;
}

interface ActivePronunciation {
  audio: HTMLAudioElement | null;
  onEnd: () => void;
}

let activePronunciation: ActivePronunciation | null = null;

function finishPronunciation(session: ActivePronunciation): void {
  if (activePronunciation !== session) return;
  activePronunciation = null;
  session.onEnd();
}

export function stopPronunciation(): void {
  const session = activePronunciation;
  activePronunciation = null;
  if (session?.audio) {
    session.audio.onended = null;
    session.audio.onerror = null;
    session.audio.pause();
    session.audio.removeAttribute("src");
  }
  window.speechSynthesis?.cancel();
  session?.onEnd();
}

function speakWithBrowser(options: PronunciationOptions, session: ActivePronunciation): void {
  if (!("speechSynthesis" in window)) {
    finishPronunciation(session);
    return;
  }

  const utterance = new SpeechSynthesisUtterance(options.word);
  utterance.lang = options.accent;
  utterance.rate = 0.85;
  const targetLanguage = options.accent.toLocaleLowerCase("en");
  const voice = window.speechSynthesis
    .getVoices()
    .find((item) => item.lang.toLocaleLowerCase("en").startsWith(targetLanguage));
  if (voice) utterance.voice = voice;
  utterance.onend = () => finishPronunciation(session);
  utterance.onerror = () => finishPronunciation(session);
  window.speechSynthesis.speak(utterance);
}

export function playPronunciation(options: PronunciationOptions): void {
  stopPronunciation();
  options.onStart();
  const session: ActivePronunciation = { audio: null, onEnd: options.onEnd };
  activePronunciation = session;

  if (options.source === "web_speech" || !options.audioUrl) {
    speakWithBrowser(options, session);
    return;
  }

  const audio = new Audio(options.audioUrl);
  session.audio = audio;
  audio.preload = "auto";
  audio.onended = () => finishPronunciation(session);
  let fallbackStarted = false;
  const fallback = () => {
    if (fallbackStarted || activePronunciation !== session) return;
    fallbackStarted = true;
    session.audio = null;
    speakWithBrowser(options, session);
  };
  audio.onerror = fallback;
  void audio.play().catch(fallback);
}
