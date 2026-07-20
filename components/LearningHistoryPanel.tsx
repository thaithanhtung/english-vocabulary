import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { getLearningDashboard, updateDailyGoal } from "../lib/learning-service";
import type { LearningDashboardSnapshot, LearningHistoryItem } from "../types/learning";

interface LearningHistoryPanelProps {
  refreshToken: number;
}

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("vi-VN", { weekday: "short" });
const HISTORY_TIME_FORMATTER = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const EMPTY_DASHBOARD: LearningDashboardSnapshot = {
  dailyGoal: 10,
  todayAttempts: 0,
  todayCorrect: 0,
  currentStreak: 0,
  bestStreak: 0,
  accuracy30Days: 0,
  attempts30Days: 0,
  lastSevenDays: [],
  recentHistory: [],
};

const REVIEW_LABELS = {
  again: "Quên",
  hard: "Khó",
  good: "Nhớ",
  easy: "Dễ",
};

const QUIZ_LABELS = {
  "word-meaning": "Từ → nghĩa",
  "meaning-word": "Nghĩa → từ",
  listening: "Nghe → nhập",
  "multiple-choice": "Trắc nghiệm",
  "fill-blank": "Điền từ",
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Không thể tải tiến độ học tập.";
}

function getActivityLabel(item: LearningHistoryItem): string {
  if (item.activity_type === "review" && item.review_rating) return `Ôn tập · ${REVIEW_LABELS[item.review_rating]}`;
  if (item.quiz_mode) return `Quiz · ${QUIZ_LABELS[item.quiz_mode]}`;
  return item.activity_type === "review" ? "Ôn tập" : "Quiz";
}

export default function LearningHistoryPanel({ refreshToken }: LearningHistoryPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [dashboard, setDashboard] = useState(EMPTY_DASHBOARD);
  const [goalDraft, setGoalDraft] = useState(10);
  const [loading, setLoading] = useState(true);
  const [savingGoal, setSavingGoal] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoading(true);
    void getLearningDashboard()
      .then((snapshot) => {
        if (!active) return;
        setDashboard(snapshot);
        setGoalDraft(snapshot.dailyGoal);
        setError("");
      })
      .catch((dashboardError) => {
        if (active) setError(getErrorMessage(dashboardError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [expanded, refreshToken]);

  const goalPercentage = Math.min(100, Math.round((dashboard.todayAttempts / Math.max(1, dashboard.dailyGoal)) * 100));
  const maxWeeklyAttempts = useMemo(
    () => Math.max(1, ...dashboard.lastSevenDays.map((day) => day.attempt_count)),
    [dashboard.lastSevenDays],
  );

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextGoal = Math.max(1, Math.min(200, Math.round(goalDraft)));
    setSavingGoal(true);
    setError("");
    try {
      await updateDailyGoal(nextGoal);
      setGoalDraft(nextGoal);
      setDashboard((current) => ({ ...current, dailyGoal: nextGoal }));
    } catch (goalError) {
      setError(getErrorMessage(goalError));
    } finally {
      setSavingGoal(false);
    }
  }

  return (
    <section className={`learning-history-panel collapsible-panel mt-[18px] rounded-2xl border border-line bg-[linear-gradient(145deg,#fffaf3,#f5eee2)] p-4 shadow-[0_9px_28px_rgba(45,55,47,.06)]${expanded ? " is-expanded" : ""}`} aria-labelledby="learning-history-title">
      <button className={`learning-history-heading collapsible-summary -m-4 flex min-h-[68px] w-[calc(100%+32px)] items-start justify-between gap-2.5 bg-transparent p-4 text-left text-[#34443a] hover:bg-[#f6f1e7]/80 hover:text-brand${expanded ? " rounded-t-[15px]" : " rounded-[15px]"}`} type="button" aria-expanded={expanded} aria-controls="learning-history-content" onClick={() => setExpanded((current) => !current)}>
        <div><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">LEARNING RHYTHM</span><h2 className="mb-0 font-serif-display text-xl" id="learning-history-title">Nhịp học của bạn</h2></div>
        <span className="collapsible-summary-meta flex shrink-0 items-center gap-2"><span className={`streak-badge whitespace-nowrap rounded-full px-[9px] py-[5px] text-[10px] font-[850]${dashboard.currentStreak > 0 ? " is-active bg-[#f7dfce] text-[#a74f2d] shadow-[0_0_0_3px_rgba(194,107,63,.08)]" : " bg-[#e7e2d8] text-[#747a75]"}`}>🔥 {dashboard.currentStreak} ngày</span><i className={`summary-caret text-lg not-italic leading-none text-[#888d88] transition-transform${expanded ? " rotate-180" : ""}`} aria-hidden="true">⌄</i></span>
      </button>

      {expanded ? <div className="collapsible-content -mx-4 -mb-4 animate-[panel-content-enter_.22s_ease-out_both] border-t border-[#d6d0c1]/70 px-4 pb-4" id="learning-history-content">
      {loading ? <div className="history-loading flex min-h-[150px] items-center justify-center gap-2 text-[11px] text-[#747d77]" role="status"><i className="size-4 animate-spin rounded-full border-2 border-[#d5dbd7] border-t-accent" aria-hidden="true" /><span>Đang tổng hợp lịch sử…</span></div> : (
        <>
          <div className="daily-goal-card mt-[15px] flex items-center justify-between gap-3.5">
            <div className="daily-goal-copy min-w-0">
              <span className="block text-[9px] font-[850] tracking-[.07em] text-[#8d755f] uppercase">Mục tiêu hôm nay</span>
              <strong className="mt-1 block font-serif-display text-2xl text-[#342f2a]">{dashboard.todayAttempts}/{dashboard.dailyGoal} lượt</strong>
              <small className="mt-[3px] block text-[9px] leading-[1.35] text-[#7f817c]">{goalPercentage >= 100 ? "Đã hoàn thành mục tiêu. Tuyệt vời!" : `Còn ${Math.max(0, dashboard.dailyGoal - dashboard.todayAttempts)} lượt để hoàn thành.`}</small>
            </div>
            <div className="daily-goal-ring grid size-[65px] shrink-0 place-items-center rounded-full p-[7px]" style={{ background: `conic-gradient(#c26b3f ${goalPercentage}%, #e7e1d5 0)` }}><span className="grid size-full place-items-center rounded-full bg-[#fffaf3] text-xs font-[850] text-[#a95833]">{goalPercentage}%</span></div>
          </div>
          <div className="goal-progress-track mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#e5ded2]"><i className="block h-full rounded-[inherit] bg-[linear-gradient(90deg,#b65d34,#df966c)] transition-[width]" style={{ width: `${goalPercentage}%` }} /></div>

          <form className="daily-goal-form mt-3 grid grid-cols-[1fr_70px_auto] items-end gap-[7px] rounded-[10px] bg-white/55 p-2.5 max-[380px]:grid-cols-[1fr_62px]" onSubmit={saveGoal}>
            <label className="m-0 self-center text-[10px] text-[#6e756f]" htmlFor="daily-goal">Mục tiêu mỗi ngày</label>
            <input className="h-[34px] rounded-[9px] border border-[#cec8b9] bg-white px-[7px] text-[11px] outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" id="daily-goal" type="number" min="1" max="200" value={goalDraft} onChange={(event) => setGoalDraft(Number(event.target.value))} />
            <button className="min-h-[34px] rounded-[9px] bg-brand px-2.5 text-[9px] font-[750] text-white hover:bg-brand-dark disabled:opacity-60 max-[380px]:col-span-full" type="submit" disabled={savingGoal || goalDraft === dashboard.dailyGoal}>{savingGoal ? "Đang lưu…" : "Cập nhật"}</button>
          </form>

          <div className="learning-stat-grid mt-3 grid grid-cols-3 gap-[7px] max-[380px]:grid-cols-1">
            {[["Streak hiện tại", dashboard.currentStreak, `Kỷ lục 12 tháng: ${dashboard.bestStreak} ngày`], ["Chính xác 30 ngày", `${dashboard.accuracy30Days}%`, `${dashboard.attempts30Days} lượt trả lời`], ["Đúng hôm nay", dashboard.todayCorrect, `trên ${dashboard.todayAttempts} lượt`]].map(([label, value, detail]) => <div className="grid min-h-[83px] place-content-center justify-items-center rounded-[11px] border border-[#e2d9cc] bg-white/65 px-[7px] py-[9px] text-center max-[380px]:min-h-[68px]" key={label}><span className="text-[8px] font-[750] text-[#7b817c]">{label}</span><strong className="my-0.5 font-serif-display text-[23px] text-[#394b40]">{value}</strong><small className="text-[7px] leading-[1.3] text-[#99948c]">{detail}</small></div>)}
          </div>

          <div className="learning-week-chart mt-3.5 rounded-xl bg-white/55 p-3">
            <div><strong className="block text-[10px] text-[#455249]">7 ngày gần đây</strong><span className="mt-0.5 block text-[8px] text-[#92958f]">Số lượt ôn và làm quiz</span></div>
            <div className="learning-week-bars mt-2 grid h-[82px] grid-cols-7 items-end gap-1.5">
              {dashboard.lastSevenDays.map((day) => {
                const date = new Date(`${day.activity_date}T12:00:00`);
                return (
                  <div className="grid h-full grid-rows-[15px_1fr_14px] items-end justify-items-center" key={day.activity_date} title={`${day.attempt_count} lượt`}>
                    <b className="text-[8px] text-[#747b76]">{day.attempt_count}</b>
                    <i className={`min-h-1.5 w-[min(18px,72%)] self-end rounded-t-[5px] rounded-b-sm${day.attempt_count === 0 ? " is-empty bg-[#ded9d0]" : " bg-[linear-gradient(180deg,#d8956e,#b65d34)]"}`} style={{ height: `${Math.max(6, (day.attempt_count / maxWeeklyAttempts) * 45)}px` }} />
                    <span className="self-end text-[8px] text-[#858a85] capitalize">{DAY_LABEL_FORMATTER.format(date)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="recent-history mt-3.5 border-t border-[#dfd7ca] pt-[13px]">
            <div className="recent-history-title flex items-end justify-between gap-2"><strong className="text-[11px] text-[#455249]">Lịch sử gần đây</strong><span className="text-[8px] text-[#92958f]">{dashboard.recentHistory.length} hoạt động mới nhất</span></div>
            {dashboard.recentHistory.length === 0 ? <p className="mt-[11px] text-[10px] leading-[1.4] text-[#858b86]">Chưa có lịch sử. Hãy ôn một từ hoặc làm quiz để bắt đầu streak.</p> : (
              <ul className="mt-2.5 grid list-none gap-1.5 p-0">
                {dashboard.recentHistory.map((item) => (
                  <li className="grid grid-cols-[28px_1fr_auto] items-center gap-2 rounded-[9px] border border-[#e5ded2] bg-white/60 p-2" key={item.id}>
                    <span className={`history-result grid size-[27px] place-items-center rounded-full text-[13px] font-black text-white${item.is_correct ? " is-correct bg-[#4c8a62]" : " is-wrong bg-[#bb5b42]"}`}>{item.is_correct ? "✓" : "×"}</span>
                    <div><strong className="block font-serif-display text-xs text-[#35463c]">{item.word}</strong><small className="mt-0.5 block text-[8px] text-[#858b86]">{getActivityLabel(item)}</small></div>
                    <time className="text-right text-[8px] text-[#92958f]" dateTime={item.answered_at}>{HISTORY_TIME_FORMATTER.format(new Date(item.answered_at))}</time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      {error ? <p className="history-error mt-2.5 rounded-lg bg-[#fee9e5] px-2.5 py-[9px] text-[9px] leading-[1.45] text-[#9b422f]" role="alert">Không tải được dữ liệu. Hãy chạy lại <code>supabase/schema.sql</code>. Chi tiết: {error}</p> : null}
      </div> : null}
    </section>
  );
}
