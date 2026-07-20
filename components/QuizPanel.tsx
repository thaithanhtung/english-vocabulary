import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { recordLearningActivity } from "../lib/learning-service";
import { playPronunciation, stopPronunciation } from "../lib/pronunciation";
import { listQuizVocabularies } from "../lib/vocabulary-service";
import type { QuizMode } from "../types/learning";
import type { PronunciationAccent, PronunciationSource } from "../types/profile";
import type { Vocabulary } from "../types/vocabulary";

interface QuizModeOption {
  value: QuizMode;
  label: string;
  description: string;
  icon: ReactNode;
}

interface QuizQuestion {
  vocabulary: Vocabulary;
  fillSentence: string | null;
  options: Vocabulary[];
}

interface AnswerFeedback {
  correct: boolean;
  submittedAnswer: string;
}

const SESSION_SIZE = 10;
const QUIZ_POOL_SIZE = 60;

const QUIZ_MODES: QuizModeOption[] = [
  { value: "word-meaning", label: "Từ → nghĩa", description: "Nhìn từ tiếng Anh và nhập nghĩa tiếng Việt.", icon: "A" },
  { value: "meaning-word", label: "Nghĩa → từ", description: "Nhìn nghĩa tiếng Việt và nhập từ tiếng Anh.", icon: "Vi" },
  { value: "listening", label: "Nghe → nhập", description: "Nghe phát âm rồi nhập lại từ vừa nghe.", icon: "♪" },
  { value: "multiple-choice", label: "Trắc nghiệm", description: "Chọn đúng nghĩa trong bốn phương án.", icon: "✓" },
  { value: "fill-blank", label: "Điền vào câu", description: "Hoàn thành từ còn thiếu trong câu ngữ cảnh.", icon: "_" },
];

const SPEAKER_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
    <path d="M4 9.5v5h3.5l4.5 4V5.5l-4.5 4H4Zm11.2-.8a5 5 0 0 1 0 6.6M17.8 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
  </svg>
);

const SPEAKING_ICON = (
  <span aria-hidden="true" className="quiz-speaking-bars"><i /><i /><i /></span>
);

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}

function normalizeAnswer(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getFillSentence(vocabulary: Vocabulary): string | null {
  const source = vocabulary.context_sentence || vocabulary.example;
  if (!source || !vocabulary.word.trim()) return null;
  const wordPattern = new RegExp(escapeRegExp(vocabulary.word.trim()), "i");
  if (!wordPattern.test(source)) return null;
  return source.replace(wordPattern, "_____");
}

function isMeaningCorrect(answer: string, expected: string): boolean {
  const normalizedAnswer = normalizeAnswer(answer);
  const normalizedExpected = normalizeAnswer(expected);
  if (!normalizedAnswer) return false;
  if (normalizedAnswer === normalizedExpected) return true;

  const acceptedMeanings = expected
    .split(/[,;/]|\bor\b/gi)
    .map(normalizeAnswer)
    .filter(Boolean);
  return acceptedMeanings.includes(normalizedAnswer);
}

function buildQuestions(pool: Vocabulary[], mode: QuizMode): QuizQuestion[] {
  let eligible = pool;
  if (mode === "fill-blank") eligible = pool.filter((item) => getFillSentence(item) !== null);

  return shuffle(eligible)
    .slice(0, SESSION_SIZE)
    .map((vocabulary) => {
      let options: Vocabulary[] = [];
      if (mode === "multiple-choice") {
        const seenMeanings = new Set([normalizeAnswer(vocabulary.meaning)]);
        const distractors: Vocabulary[] = [];
        for (const candidate of shuffle(pool)) {
          const meaning = normalizeAnswer(candidate.meaning);
          if (candidate.id === vocabulary.id || seenMeanings.has(meaning)) continue;
          seenMeanings.add(meaning);
          distractors.push(candidate);
          if (distractors.length === 3) break;
        }
        options = shuffle([vocabulary, ...distractors]);
      }

      return { vocabulary, fillSentence: getFillSentence(vocabulary), options };
    });
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Không thể chuẩn bị bài quiz. Vui lòng thử lại.";
}

interface QuizPanelProps {
  onActivityRecorded?: () => void;
  pronunciationAccent: PronunciationAccent;
  pronunciationSource: PronunciationSource;
}

export default function QuizPanel({ onActivityRecorded, pronunciationAccent, pronunciationSource }: QuizPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<QuizMode>("word-meaning");
  const [activeMode, setActiveMode] = useState<QuizMode>("word-meaning");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState("");
  const [trackingError, setTrackingError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const pendingRecordsRef = useRef<Promise<void>[]>([]);

  const currentQuestion = questions[questionIndex];
  const modeDetails = useMemo(
    () => QUIZ_MODES.find((item) => item.value === (active ? activeMode : mode)) ?? QUIZ_MODES[0],
    [active, activeMode, mode],
  );

  useEffect(() => () => stopPronunciation(), []);

  async function startQuiz() {
    setLoading(true);
    setError("");
    stopPronunciation();
    setSpeaking(false);
    try {
      const pool = await listQuizVocabularies(QUIZ_POOL_SIZE);
      const uniqueMeanings = new Set(pool.map((item) => normalizeAnswer(item.meaning))).size;
      if (mode === "multiple-choice" && uniqueMeanings < 4) {
        throw new Error("Bạn cần ít nhất 4 từ có nghĩa khác nhau để chơi trắc nghiệm.");
      }

      const nextQuestions = buildQuestions(pool, mode);
      if (nextQuestions.length === 0) {
        throw new Error(mode === "fill-blank" ? "Chưa có từ nào xuất hiện trong câu ví dụ hoặc ngữ cảnh để tạo câu hỏi." : "Bạn cần lưu ít nhất một từ để bắt đầu quiz.");
      }
      if (mode === "multiple-choice" && nextQuestions.some((item) => item.options.length < 4)) {
        throw new Error("Bạn cần ít nhất 4 từ có nghĩa khác nhau để chơi trắc nghiệm.");
      }

      setActiveMode(mode);
      setQuestions(nextQuestions);
      setQuestionIndex(0);
      setAnswer("");
      setFeedback(null);
      setScore(0);
      setTrackingError("");
      pendingRecordsRef.current = [];
      setFinished(false);
      setActive(true);
    } catch (quizError) {
      setError(getErrorMessage(quizError));
    } finally {
      setLoading(false);
    }
  }

  function speakCurrentWord() {
    if (!currentQuestion) return;
    if (speaking) {
      stopPronunciation();
      setSpeaking(false);
      return;
    }

    playPronunciation({
      word: currentQuestion.vocabulary.word,
      audioUrl: currentQuestion.vocabulary.audio_url,
      accent: pronunciationAccent,
      source: pronunciationSource,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  }

  function submitAnswer(submittedAnswer = answer) {
    if (!currentQuestion || feedback) return;
    const expected = currentQuestion.vocabulary;
    const correct = activeMode === "word-meaning"
      ? isMeaningCorrect(submittedAnswer, expected.meaning)
      : normalizeAnswer(submittedAnswer) === normalizeAnswer(expected.word);

    setAnswer(submittedAnswer);
    setFeedback({ correct, submittedAnswer });
    if (correct) setScore((current) => current + 1);

    const selectedOption = activeMode === "multiple-choice"
      ? currentQuestion.options.find((option) => option.word === submittedAnswer)
      : null;
    const recordPromise = recordLearningActivity({
      vocabularyId: expected.id,
      word: expected.word,
      activityType: "quiz",
      isCorrect: correct,
      quizMode: activeMode,
      submittedAnswer: selectedOption?.meaning ?? submittedAnswer,
      expectedAnswer: activeMode === "word-meaning" || activeMode === "multiple-choice" ? expected.meaning : expected.word,
    }).catch((activityError) => {
      setTrackingError(getErrorMessage(activityError));
    });
    pendingRecordsRef.current.push(recordPromise);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitAnswer();
  }

  function flushPendingRecords() {
    const pendingRecords = pendingRecordsRef.current;
    pendingRecordsRef.current = [];
    if (pendingRecords.length > 0) {
      void Promise.allSettled(pendingRecords).then(() => onActivityRecorded?.());
    }
  }

  function nextQuestion() {
    stopPronunciation();
    setSpeaking(false);
    if (questionIndex >= questions.length - 1) {
      setFinished(true);
      flushPendingRecords();
      return;
    }
    setQuestionIndex((current) => current + 1);
    setAnswer("");
    setFeedback(null);
  }

  function closeQuiz() {
    stopPronunciation();
    setSpeaking(false);
    setActive(false);
    setFinished(false);
    setFeedback(null);
    setQuestions([]);
    flushPendingRecords();
  }

  function togglePanel() {
    if (expanded) {
      stopPronunciation();
      setSpeaking(false);
    }
    setExpanded((current) => !current);
  }

  const expectedAnswer = currentQuestion
    ? activeMode === "word-meaning" || activeMode === "multiple-choice"
      ? currentQuestion.vocabulary.meaning
      : currentQuestion.vocabulary.word
    : "";

  return (
    <section className={`quiz-panel collapsible-panel mt-[18px] rounded-2xl border border-line bg-[linear-gradient(150deg,#fffdf7,#f8f1e7)] p-4 shadow-[0_9px_28px_rgba(45,55,47,.06)]${expanded ? " is-expanded" : ""}`} aria-labelledby="quiz-title">
      <button className={`quiz-heading collapsible-summary -m-4 flex min-h-[68px] w-[calc(100%+32px)] items-start justify-between gap-2.5 bg-transparent p-4 text-left text-[#34443a] hover:bg-[#f6f1e7]/80 hover:text-brand${expanded ? " rounded-t-[15px]" : " rounded-[15px]"}`} type="button" aria-expanded={expanded} aria-controls="quiz-content" onClick={togglePanel}>
        <div><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">PRACTICE LAB</span><h2 className="mb-0 font-serif-display text-xl" id="quiz-title">Flashcard & Quiz</h2></div>
        <span className="collapsible-summary-meta flex shrink-0 items-center gap-2"><span className="quiz-session-badge whitespace-nowrap rounded-full bg-[#e7edf6] px-[9px] py-[5px] text-[10px] font-extrabold text-[#496681]">{active ? "Đang luyện tập" : `Tối đa ${SESSION_SIZE} câu`}</span><i className={`summary-caret text-lg not-italic leading-none text-[#888d88] transition-transform${expanded ? " rotate-180" : ""}`} aria-hidden="true">⌄</i></span>
      </button>

      {expanded ? <div className="collapsible-content -mx-4 -mb-4 animate-[panel-content-enter_.22s_ease-out_both] border-t border-[#d6d0c1]/70 px-4 pb-4" id="quiz-content">
      {active ? <div className="quiz-active-actions mt-[11px] flex justify-end"><button className="quiz-close min-h-[29px] rounded-[9px] border border-[#d5cec0] bg-transparent px-[9px] text-[10px] text-[#747c76] hover:border-[#a65439] hover:bg-[#f8e9e3] hover:text-[#a14b30]" type="button" onClick={closeQuiz}>Kết thúc phiên</button></div> : null}
      {!active ? (
        <div className="quiz-setup">
          <p className="my-[13px] text-[11px] leading-[1.45] text-[#6d756f]">Chọn một cách luyện tập. Từ được lấy ngẫu nhiên từ bộ từ vựng của bạn.</p>
          <div className="quiz-mode-grid grid grid-cols-2 gap-[7px] max-[380px]:grid-cols-1">
            {QUIZ_MODES.map((item) => (
              <button className={`quiz-mode grid min-h-[92px] grid-cols-[30px_1fr] grid-rows-[auto_1fr] gap-x-2 border p-2.5 text-left hover:border-[#9bbba8] hover:bg-[#f2f8f4] hover:text-brand last:col-span-full last:min-h-[75px] max-[380px]:last:col-auto${mode === item.value ? " is-selected border-[#39775a] bg-[#e9f3ec] text-brand shadow-[inset_0_0_0_1px_#39775a]" : " border-[#ddd7ca] bg-white/70 text-[#4c5850]"}`} type="button" key={item.value} aria-pressed={mode === item.value} onClick={() => setMode(item.value)}>
                <span className={`row-span-2 grid size-[29px] place-items-center rounded-[9px] font-serif-display text-[13px] font-extrabold${mode === item.value ? " bg-[#39775a] text-white" : " bg-[#eee8dc] text-[#9b5a39]"}`}>{item.icon}</span><strong className="self-end text-[11px]">{item.label}</strong><small className="mt-[3px] text-[8px] leading-[1.35] font-semibold text-[#858b86]">{item.description}</small>
              </button>
            ))}
          </div>
          {error ? <p className="quiz-error mt-2.5 rounded-lg bg-[#fee9e5] px-2.5 py-[9px] text-[10px] leading-[1.4] text-[#9b422f]" role="alert">{error}</p> : null}
          <button className="quiz-start mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark disabled:opacity-60" type="button" disabled={loading} onClick={() => void startQuiz()}>
            {loading ? <><i className="size-[15px] animate-spin rounded-full border-2 border-white/35 border-t-white" /> Đang chuẩn bị câu hỏi…</> : `Bắt đầu ${modeDetails.label}`}
          </button>
        </div>
      ) : finished ? (
        <div className="quiz-result grid animate-[answer-enter_.25s_ease-out_both] justify-items-center px-2.5 pt-6 pb-[9px] text-center" aria-live="polite">
          <div className="quiz-result-ring grid size-[104px] place-content-center rounded-full border-8 border-[#dcebe1] border-t-[#39775a] bg-white"><strong className="block font-serif-display text-[28px] text-brand">{score}/{questions.length}</strong><span className="mt-[3px] block text-[9px] font-extrabold text-[#7c847e] uppercase">câu đúng</span></div>
          <h3 className="mt-3.5 mb-1 font-serif-display text-[22px] text-[#2b4938]">{score === questions.length ? "Xuất sắc!" : score >= questions.length * 0.7 ? "Làm tốt lắm!" : "Tiếp tục luyện nhé!"}</h3>
          <p className="text-[10px] text-[#767f79]">Bạn đã hoàn thành chế độ {modeDetails.label.toLocaleLowerCase("vi-VN")}.</p>
          <div className="flex gap-2"><button className="min-h-[38px] rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark" type="button" onClick={() => void startQuiz()}>Làm lại</button><button className="secondary min-h-[38px] rounded-[9px] border border-brand bg-transparent px-[14px] font-[750] text-brand hover:bg-[#edf5ef]" type="button" onClick={closeQuiz}>Chọn chế độ khác</button></div>
        </div>
      ) : currentQuestion ? (
        <div className="quiz-question">
          <div className="quiz-progress-row mt-3.5 flex items-center justify-between gap-2.5 text-[10px] text-[#788179]">
            <span>{modeDetails.label}</span><strong>Câu {questionIndex + 1}/{questions.length}</strong>
          </div>
          <div className="quiz-progress-track mt-[7px] h-[5px] overflow-hidden rounded-full bg-[#e1ddd2]"><i className="block h-full rounded-[inherit] bg-[linear-gradient(90deg,#39775a,#77ab86)] transition-[width]" style={{ width: `${((questionIndex + (feedback ? 1 : 0)) / questions.length) * 100}%` }} /></div>

          <div className={`quiz-prompt mt-3 grid place-content-center justify-items-center rounded-[14px] border border-[#e1dacd] bg-white/80 px-3.5 py-[18px] text-center${activeMode === "listening" ? " is-listening min-h-[170px]" : " min-h-[150px]"}`}>
            {activeMode === "word-meaning" || activeMode === "multiple-choice" ? (
              <><span className="text-[9px] font-[850] tracking-[.06em] text-[#8a8175] uppercase">Từ này có nghĩa là gì?</span><h3 className="my-2.5 mb-[3px] max-w-full [overflow-wrap:anywhere] font-serif-display text-[27px] leading-[1.15] text-[#26352c]">{currentQuestion.vocabulary.word}</h3>{currentQuestion.vocabulary.phonetic ? <small className="text-[10px] text-[#808781]">{currentQuestion.vocabulary.phonetic}</small> : null}</>
            ) : activeMode === "meaning-word" ? (
              <><span className="text-[9px] font-[850] tracking-[.06em] text-[#8a8175] uppercase">Từ tiếng Anh tương ứng là gì?</span><h3 className="mt-2.5 mb-[3px] max-w-full font-serif-display text-[27px] leading-[1.15] text-[#26352c]">{currentQuestion.vocabulary.meaning}</h3></>
            ) : activeMode === "fill-blank" ? (
              <><span className="text-[9px] font-[850] tracking-[.06em] text-[#8a8175] uppercase">Điền từ còn thiếu</span><blockquote className="my-2 mt-3 border-0 p-0 font-serif-display text-[17px] leading-[1.45] text-[#34473b]">{currentQuestion.fillSentence}</blockquote><small className="text-[10px] text-[#808781]">Gợi ý: {currentQuestion.vocabulary.meaning}</small></>
            ) : (
              <><span className="text-[9px] font-[850] tracking-[.06em] text-[#8a8175] uppercase">Nghe và nhập từ bạn nghe được</span><button className={`quiz-listen my-[9px] mt-[13px] grid min-h-[62px] w-[62px] place-items-center rounded-full p-0 shadow-[0_6px_18px_rgba(45,96,68,.13)] transition-transform hover:scale-105${speaking ? " is-speaking bg-brand text-white" : " bg-[#e3f0e7] text-brand hover:bg-brand hover:text-white"}`} type="button" aria-label={speaking ? "Dừng phát âm" : "Nghe phát âm"} onClick={speakCurrentWord}>{speaking ? SPEAKING_ICON : SPEAKER_ICON}</button><small className="text-[10px] text-[#808781]">Nhấn vào loa để nghe lại</small></>
            )}
          </div>

          {activeMode === "multiple-choice" ? (
            <div className="quiz-options mt-[11px] grid grid-cols-2 gap-2 max-[380px]:grid-cols-1">
              {currentQuestion.options.map((option) => {
                const isSelected = feedback?.submittedAnswer === option.word;
                const isCorrectOption = option.id === currentQuestion.vocabulary.id;
                const resultClass = feedback ? isCorrectOption
                  ? " is-correct border-[#55a071] bg-[#dff1e5] text-[#22603d] opacity-100"
                  : isSelected ? " is-wrong border-[#d18170] bg-[#f9e4df] text-[#993f2e] opacity-100" : "" : "";
                return <button className={`min-h-[54px] rounded-[9px] border border-[#dcd6ca] bg-white p-2 text-[11px] leading-[1.35] text-[#46534b] hover:border-[#39775a] hover:bg-[#edf5ef] hover:text-brand disabled:cursor-default disabled:opacity-70${isSelected ? " is-selected border-[#7e9587]" : ""}${resultClass}`} type="button" disabled={feedback !== null} key={option.id} onClick={() => submitAnswer(option.word)}>{option.meaning}</button>;
              })}
            </div>
          ) : (
            <form className="quiz-answer-form mt-[11px] flex gap-2 max-[380px]:flex-col" onSubmit={handleSubmit}>
              <input className="h-10 min-w-0 flex-1 rounded-[9px] border border-[#cec8b9] bg-white px-[11px] text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" autoFocus autoComplete="off" disabled={feedback !== null} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={activeMode === "word-meaning" ? "Nhập nghĩa tiếng Việt…" : "Nhập từ tiếng Anh…"} aria-label="Câu trả lời" />
              {!feedback ? <button className="shrink-0 rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark disabled:opacity-60" type="submit" disabled={!answer.trim()}>Kiểm tra</button> : null}
            </form>
          )}

          {feedback ? (
            <div className={`quiz-feedback mt-[11px] grid animate-[answer-enter_.2s_ease-out_both] grid-cols-[32px_1fr_auto] items-center gap-2 rounded-[11px] p-2.5 max-[380px]:grid-cols-[32px_1fr]${feedback.correct ? " is-correct bg-[#e4f2e8] text-brand" : " is-wrong bg-[#f9e6e1] text-[#98432f]"}`} aria-live="polite">
              <span className={`grid size-8 place-items-center rounded-full text-lg font-black text-white${feedback.correct ? " bg-[#39775a]" : " bg-[#b6543b]"}`}>{feedback.correct ? "✓" : "×"}</span>
              <div><strong className="block text-[11px]">{feedback.correct ? "Chính xác!" : "Chưa đúng"}</strong>{!feedback.correct ? <p className="mt-[3px] mb-0 text-[9px]">Đáp án: <b>{expectedAnswer}</b></p> : null}</div>
              <button className={`min-h-[31px] rounded-[9px] px-[9px] text-[9px] text-white max-[380px]:col-span-full${feedback.correct ? " bg-brand hover:bg-brand-dark" : " bg-[#9c4833] hover:bg-[#843b2a]"}`} type="button" onClick={nextQuestion}>{questionIndex === questions.length - 1 ? "Xem kết quả" : "Câu tiếp →"}</button>
            </div>
          ) : null}
          {trackingError ? <p className="quiz-tracking-error mt-2.5 rounded-lg bg-[#fee9e5] px-2.5 py-[9px] text-[9px] leading-[1.45] text-[#9b422f]" role="alert">Không lưu được lịch sử quiz: {trackingError}</p> : null}
        </div>
      ) : null}
      </div> : null}
    </section>
  );
}
