import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import ProfilePanel from "../../components/ProfilePanel";
import { recordLearningActivity } from "../../lib/learning-service";
import { DEFAULT_PRONUNCIATION_ACCENT, DEFAULT_PRONUNCIATION_SOURCE } from "../../lib/profile-service";
import { playPronunciation, stopPronunciation } from "../../lib/pronunciation";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import {
  deleteVocabulary,
  createVocabularyCollection,
  deleteVocabularyCollection,
  getVocabularyStatistics,
  listDueVocabularies,
  listVocabularyCollections,
  listVocabularyTags,
  listVocabulariesPage,
  reviewVocabulary,
  updateVocabulary,
  updateVocabularyStatus,
} from "../../lib/vocabulary-service";
import type { VocabularyStatisticsSnapshot } from "../../lib/vocabulary-service";
import type { VocabularyChangedMessage } from "../../types/messages";
import type { PronunciationAccent, PronunciationSource, UserProfileSettings } from "../../types/profile";
import type { ReviewRating, Vocabulary, VocabularyCollection, VocabularyEditInput, VocabularyStatus, VocabularyTagSummary } from "../../types/vocabulary";
const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("vi-VN", { weekday: "short" });
const PAGE_SIZE = 20;
const EMPTY_STATISTICS: VocabularyStatisticsSnapshot = {
  total: 0,
  newCount: 0,
  learningCount: 0,
  masteredCount: 0,
  recentCreatedAt: [],
};
const EDIT_LABEL_CLASS = "mb-3 grid gap-1.5 text-xs font-bold text-[#536058]";
const EDIT_INPUT_CLASS = "h-10 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10";
const EDIT_TEXTAREA_CLASS = "min-h-[66px] w-full resize-y rounded-[9px] border border-[#cec8b9] bg-white px-[11px] py-2.5 text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10";
const SHELL_CLASS = "shell min-h-screen min-w-[320px] bg-canvas px-[18px] pt-6 pb-12 text-ink min-[480px]:px-6";
const CENTERED_SHELL_CLASS = `${SHELL_CLASS} centered grid content-center place-items-center`;
const AUTH_INPUT_CLASS = "h-10 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10";
const PRIMARY_BUTTON_CLASS = "min-h-[38px] rounded-[9px] bg-brand px-3.5 font-bold text-white transition-colors hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-wait disabled:opacity-60";
const LearningHistoryPanel = lazy(() => import("../../components/LearningHistoryPanel"));
const QuizPanel = lazy(() => import("../../components/QuizPanel"));

const LAZY_PANEL_FALLBACK = (
  <section className="mt-[18px] flex min-h-[68px] items-center gap-2 rounded-2xl border border-line bg-paper px-4 text-[11px] font-semibold text-muted shadow-card" role="status">
    <i className="size-4 animate-spin rounded-full border-2 border-[#d5dbd7] border-t-brand" aria-hidden="true" />
    <span>Đang tải khu vực học tập…</span>
  </section>
);

type GroupMode = "date" | "status" | "letter" | "collection";
type StatusFilter = "all" | VocabularyStatus;
type VirtualListRow =
  | { type: "group"; key: string; label: string; count: number }
  | { type: "word"; key: string; item: Vocabulary };

const STATUS_LABELS: Record<VocabularyStatus, string> = {
  new: "Từ mới",
  learning: "Đang học",
  mastered: "Đã thuộc",
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Đã xảy ra lỗi. Vui lòng thử lại.";
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDateGroup(createdAt: string): string {
  const created = new Date(createdAt);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const createdDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());
  const dayDifference = Math.round((today.getTime() - createdDay.getTime()) / 86_400_000);

  if (dayDifference === 0) return "Hôm nay";
  if (dayDifference === 1) return "Hôm qua";
  if (dayDifference < 7) return "7 ngày qua";
  if (created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth())
    return "Tháng này";
  return "Cũ hơn";
}

function getGroupLabel(item: Vocabulary, groupMode: GroupMode): string {
  if (groupMode === "status") return STATUS_LABELS[item.status];
  if (groupMode === "letter") return item.word.charAt(0).toLocaleUpperCase("en") || "#";
  if (groupMode === "collection") return item.collection?.name || "Chưa có collection";
  return getDateGroup(item.created_at);
}

function parseTags(value: string): string[] {
  return Array.from(new Set(value
    .split(/[,;\n]/)
    .map((tag) => tag.trim().replace(/^#+/, ""))
    .filter(Boolean)))
    .slice(0, 12);
}

const SPEAKER_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
    <path
      d="M4 9.5v5h3.5l4.5 4V5.5l-4.5 4H4Zm11.2-.8a5 5 0 0 1 0 6.6M17.8 6a8.5 8.5 0 0 1 0 12"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

const SPEAKING_ICON = (
  <span aria-hidden="true" className="speaking-bars">
    <i /><i /><i />
  </span>
);

const EDIT_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17">
    <path d="m4 20 4.1-.9L18.7 8.5a2.1 2.1 0 0 0-3-3L5.1 16.1 4 20Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    <path d="m14.5 6.7 2.8 2.8" fill="none" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [tagFilter, setTagFilter] = useState("");
  const [collectionFilter, setCollectionFilter] = useState("");
  const [groupMode, setGroupMode] = useState<GroupMode>("date");
  const [collections, setCollections] = useState<VocabularyCollection[]>([]);
  const [tagSummaries, setTagSummaries] = useState<VocabularyTagSummary[]>([]);
  const [collectionNameDraft, setCollectionNameDraft] = useState("");
  const [savingCollection, setSavingCollection] = useState(false);
  const [items, setItems] = useState<Vocabulary[]>([]);
  const [statisticsSnapshot, setStatisticsSnapshot] = useState(EMPTY_STATISTICS);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingResults, setLoadingResults] = useState(false);
  const [queryTotal, setQueryTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pronunciationAccent, setPronunciationAccent] = useState<PronunciationAccent>(DEFAULT_PRONUNCIATION_ACCENT);
  const [pronunciationSource, setPronunciationSource] = useState<PronunciationSource>(DEFAULT_PRONUNCIATION_SOURCE);
  const [progressExpanded, setProgressExpanded] = useState(false);
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const [editingItem, setEditingItem] = useState<Vocabulary | null>(null);
  const [editDraft, setEditDraft] = useState<VocabularyEditInput | null>(null);
  const [editTagsDraft, setEditTagsDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");
  const [dueItems, setDueItems] = useState<Vocabulary[]>([]);
  const [dueTotal, setDueTotal] = useState(0);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewRevealed, setReviewRevealed] = useState(false);
  const [learningRefreshToken, setLearningRefreshToken] = useState(0);
  const virtualListRef = useRef<HTMLDivElement | null>(null);
  const editDialogRef = useRef<HTMLElement | null>(null);
  const editorReturnFocusRef = useRef<HTMLElement | null>(null);
  const isLoadingMoreRef = useRef(false);
  const savingEditRef = useRef(false);
  const queryVersionRef = useRef(0);
  const activeQueryKeyRef = useRef("");
  const [listScrollMargin, setListScrollMargin] = useState(0);

  activeQueryKeyRef.current = `${debouncedSearch}\u0000${statusFilter}\u0000${tagFilter}\u0000${collectionFilter}`;
  savingEditRef.current = savingEdit;

  const loadInitialPage = useCallback(async () => {
    const requestVersion = ++queryVersionRef.current;
    const queryKey = activeQueryKeyRef.current;
    isLoadingMoreRef.current = false;
    setHasMore(false);
    setLoadingMore(false);
    setLoadingResults(true);
    try {
      const firstPage = await listVocabulariesPage(0, PAGE_SIZE, {
        search: debouncedSearch,
        status: statusFilter,
        tag: tagFilter,
        collectionId: collectionFilter,
      });
      if (requestVersion !== queryVersionRef.current || queryKey !== activeQueryKeyRef.current) return;
      setItems(firstPage.items);
      setQueryTotal(firstPage.total);
      setHasMore(firstPage.items.length < firstPage.total);
      setMessage("");
    } catch (error) {
      if (requestVersion === queryVersionRef.current) setMessage(getErrorMessage(error));
    } finally {
      if (requestVersion === queryVersionRef.current) setLoadingResults(false);
    }
  }, [collectionFilter, debouncedSearch, statusFilter, tagFilter]);

  const refreshTaxonomy = useCallback(async () => {
    try {
      const [nextCollections, nextTags] = await Promise.all([
        listVocabularyCollections(),
        listVocabularyTags(),
      ]);
      setCollections(nextCollections);
      setTagSummaries(nextTags);
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  }, []);

  const refreshStatistics = useCallback(async () => {
    try {
      setStatisticsSnapshot(await getVocabularyStatistics());
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  }, []);

  const loadReviewQueue = useCallback(async () => {
    setLoadingReviews(true);
    try {
      const queue = await listDueVocabularies();
      setDueItems(queue.items);
      setDueTotal(queue.total);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!hasMore || isLoadingMoreRef.current) return;

    isLoadingMoreRef.current = true;
    const requestVersion = queryVersionRef.current;
    const queryKey = activeQueryKeyRef.current;
    setLoadingMore(true);
    try {
      const nextPage = await listVocabulariesPage(items.length, PAGE_SIZE, {
        search: debouncedSearch,
        status: statusFilter,
        tag: tagFilter,
        collectionId: collectionFilter,
      });
      if (requestVersion !== queryVersionRef.current || queryKey !== activeQueryKeyRef.current) return;
      setItems((current) => {
        const existingIds = new Set(current.map((item) => item.id));
        return [...current, ...nextPage.items.filter((item) => !existingIds.has(item.id))];
      });
      setQueryTotal(nextPage.total);
      setHasMore(items.length + nextPage.items.length < nextPage.total);
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      if (requestVersion === queryVersionRef.current && queryKey === activeQueryKeyRef.current) {
        isLoadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [collectionFilter, debouncedSearch, hasMore, items.length, statusFilter, tagFilter]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => () => stopPronunciation(), []);

  const handleProfileSettingsChange = useCallback((settings: UserProfileSettings) => {
    setPronunciationAccent(settings.pronunciationAccent);
    setPronunciationSource(settings.pronunciationSource);
  }, []);

  useEffect(() => {
    if (!editingItem) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = editDialogRef.current;
    const focusableSelector = "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";
    const firstFocusable = dialog?.querySelector<HTMLElement>(focusableSelector);
    (firstFocusable ?? dialog)?.focus();
    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingEditRef.current) {
        closeEditor();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };
    window.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleDialogKeyDown);
      editorReturnFocusRef.current?.focus();
      editorReturnFocusRef.current = null;
    };
  }, [editingItem]);

  useEffect(() => {
    const debounceTimer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(debounceTimer);
  }, [search]);

  useEffect(() => {
    const onVocabularyChanged = (message: VocabularyChangedMessage) => {
      if (message.type !== "VOCABULARY_ADDED" && message.type !== "VOCABULARY_DELETED") return;

      void loadInitialPage();
      void refreshStatistics();
      void loadReviewQueue();
      void refreshTaxonomy();
    };

    chrome.runtime.onMessage.addListener(onVocabularyChanged);
    return () => chrome.runtime.onMessage.removeListener(onVocabularyChanged);
  }, [loadInitialPage, loadReviewQueue, refreshStatistics, refreshTaxonomy]);

  useEffect(() => {
    if (session) void loadInitialPage();
    else {
      queryVersionRef.current += 1;
      setItems([]);
      setHasMore(false);
      setQueryTotal(0);
    }
  }, [session, loadInitialPage]);

  useEffect(() => {
    if (session) {
      void refreshStatistics();
      void loadReviewQueue();
      void refreshTaxonomy();
    } else {
      setStatisticsSnapshot(EMPTY_STATISTICS);
      setDueItems([]);
      setDueTotal(0);
      setCollections([]);
      setTagSummaries([]);
    }
  }, [session, loadReviewQueue, refreshStatistics, refreshTaxonomy]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, Vocabulary[]>();

    for (const item of items) {
      const label = getGroupLabel(item, groupMode);
      const group = groups.get(label);
      if (group) group.push(item);
      else groups.set(label, [item]);
    }

    const entries = Array.from(groups.entries());
    if (groupMode === "letter") entries.sort(([a], [b]) => a.localeCompare(b, "en"));
    if (groupMode === "status") {
      const statusOrder = new Map([["Từ mới", 0], ["Đang học", 1], ["Đã thuộc", 2]]);
      entries.sort(([a], [b]) => (statusOrder.get(a) ?? 3) - (statusOrder.get(b) ?? 3));
    }
    if (groupMode === "collection") {
      entries.sort(([a], [b]) => {
        if (a === "Chưa có collection") return 1;
        if (b === "Chưa có collection") return -1;
        return a.localeCompare(b, "vi");
      });
    }

    return { entries, visibleCount: items.length };
  }, [groupMode, items]);

  const virtualRows = useMemo<VirtualListRow[]>(() => {
    const rows: VirtualListRow[] = [];
    for (const [label, groupItems] of groupedItems.entries) {
      rows.push({ type: "group", key: `group-${label}`, label, count: groupItems.length });
      for (const item of groupItems) rows.push({ type: "word", key: item.id, item });
    }
    return rows;
  }, [groupedItems.entries]);

  const getVirtualRowKey = useCallback(
    (index: number) => virtualRows[index]?.key ?? "virtual-list-footer",
    [virtualRows],
  );

  const rowVirtualizer = useWindowVirtualizer<HTMLDivElement>({
    count: virtualRows.length + (items.length > 0 ? 1 : 0),
    estimateSize: (index) => virtualRows[index]?.type === "group" ? 35 : virtualRows[index]?.type === "word" ? 185 : 58,
    getItemKey: getVirtualRowKey,
    overscan: 8,
    scrollMargin: listScrollMargin,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVirtualIndex = virtualItems.length > 0 ? virtualItems[virtualItems.length - 1].index : -1;

  useLayoutEffect(() => {
    let animationFrame = 0;
    const updateScrollMargin = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
      const element = virtualListRef.current;
        if (!element) return;
        const nextScrollMargin = Math.round(element.getBoundingClientRect().top + window.scrollY);
        setListScrollMargin((currentScrollMargin) =>
          currentScrollMargin === nextScrollMargin ? currentScrollMargin : nextScrollMargin,
        );
      });
    };
    updateScrollMargin();
    const layoutObserver = new ResizeObserver(updateScrollMargin);
    layoutObserver.observe(document.body);
    window.addEventListener("resize", updateScrollMargin);
    return () => {
      window.cancelAnimationFrame(animationFrame);
      layoutObserver.disconnect();
      window.removeEventListener("resize", updateScrollMargin);
    };
  }, [session]);

  useEffect(() => {
    if (hasMore && lastVirtualIndex >= Math.max(0, virtualRows.length - 4)) void loadMore();
  }, [hasMore, lastVirtualIndex, loadMore, virtualRows.length]);

  const statistics = useMemo(() => {
    const now = new Date();
    const dailyActivity = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      date.setDate(date.getDate() - (6 - index));
      return {
        key: toLocalDateKey(date),
        label: index === 6 ? "Nay" : WEEKDAY_FORMATTER.format(date).replace("Th ", "T"),
        count: 0,
      };
    });
    const dayByKey = new Map(dailyActivity.map((day) => [day.key, day]));
    for (const createdAt of statisticsSnapshot.recentCreatedAt) {
      const activityDay = dayByKey.get(toLocalDateKey(new Date(createdAt)));
      if (activityDay) activityDay.count += 1;
    }

    const { total, newCount, learningCount, masteredCount } = statisticsSnapshot;
    const addedThisWeek = dailyActivity.reduce((sum, day) => sum + day.count, 0);
    return {
      total,
      newCount,
      learningCount,
      masteredCount,
      masteredPercentage: total === 0 ? 0 : Math.round((masteredCount / total) * 100),
      addedToday: dailyActivity[6].count,
      addedThisWeek,
      dailyActivity,
      maxDaily: Math.max(1, ...dailyActivity.map((day) => day.count)),
    };
  }, [statisticsSnapshot]);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authBusy) return;

    setMessage("");
    if (authMode === "sign-up" && password !== confirmPassword) {
      setMessage("Mật khẩu xác nhận không khớp.");
      return;
    }

    setAuthBusy(true);
    try {
      const credentials = { email: email.trim(), password };
      const result = authMode === "sign-in"
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp(credentials);

      if (result.error) {
        setMessage(result.error.message);
      } else if (authMode === "sign-up" && !result.data.session) {
        setMessage("Tài khoản đã được tạo nhưng Supabase vẫn đang bật xác nhận email. Hãy tắt Confirm email trong Dashboard rồi thử lại.");
      }
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setAuthBusy(false);
    }
  }

  function changeAuthMode(mode: "sign-in" | "sign-up") {
    if (authBusy || mode === authMode) return;
    setAuthMode(mode);
    setConfirmPassword("");
    setMessage("");
  }

  async function handleStatus(id: string, status: VocabularyStatus) {
    try {
      await updateVocabularyStatus(id, status);
      setItems((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
      void loadInitialPage();
      void refreshStatistics();
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteVocabulary(id);
      setItems((current) => current.filter((item) => item.id !== id));
      void loadInitialPage();
      void refreshStatistics();
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  }

  function openEditor(item: Vocabulary) {
    editorReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditingItem(item);
    setEditDraft({
      word: item.word,
      meaning: item.meaning,
      phonetic: item.phonetic ?? "",
      example: item.example ?? "",
      context_sentence: item.context_sentence ?? "",
      notes: item.notes ?? "",
      tags: item.tags ?? [],
      collection_id: item.collection_id,
    });
    setEditTagsDraft((item.tags ?? []).join(", "));
    setEditError("");
  }

  function closeEditor() {
    if (savingEdit) return;
    setEditingItem(null);
    setEditDraft(null);
    setEditTagsDraft("");
    setEditError("");
  }

  function updateEditDraft(
    field: Exclude<keyof VocabularyEditInput, "tags" | "collection_id">,
    value: string,
  ) {
    setEditDraft((current) => current ? { ...current, [field]: value } : current);
  }

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingItem || !editDraft?.word.trim() || !editDraft.meaning.trim()) return;

    setSavingEdit(true);
    setEditError("");
    try {
      const updated = await updateVocabulary(editingItem.id, {
        ...editDraft,
        tags: parseTags(editTagsDraft),
      });
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      setEditingItem(null);
      setEditDraft(null);
      setEditTagsDraft("");
      void loadInitialPage();
      void refreshTaxonomy();
    } catch (error) {
      setEditError(getErrorMessage(error));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCreateCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!collectionNameDraft.trim() || savingCollection) return;
    setSavingCollection(true);
    try {
      const created = await createVocabularyCollection(collectionNameDraft);
      setCollections((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name, "vi")));
      setCollectionNameDraft("");
      setMessage("");
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setSavingCollection(false);
    }
  }

  async function handleDeleteCollection() {
    if (!collectionFilter) return;
    const collection = collections.find((item) => item.id === collectionFilter);
    if (!collection || !window.confirm(`Xóa collection “${collection.name}”? Các từ bên trong sẽ không bị xóa.`)) return;
    try {
      await deleteVocabularyCollection(collection.id);
      setCollectionFilter("");
      setCollections((current) => current.filter((item) => item.id !== collection.id));
      setItems((current) => current.map((item) => item.collection_id === collection.id
        ? { ...item, collection_id: null, collection: null }
        : item));
      setMessage("");
    } catch (error) {
      setMessage(getErrorMessage(error));
    }
  }

  async function handleReview(rating: ReviewRating) {
    const current = dueItems[0];
    if (!current || reviewing) return;

    setReviewing(true);
    try {
      const updated = await reviewVocabulary(current, rating);
      setItems((existing) => existing.map((item) => item.id === updated.id ? updated : item));
      setReviewRevealed(false);
      const historyErrorPromise = recordLearningActivity({
          vocabularyId: current.id,
          word: current.word,
          activityType: "review",
          isCorrect: rating !== "again",
          reviewRating: rating,
          expectedAnswer: current.meaning,
        })
        .then(() => null)
        .catch((historyError: unknown) => historyError);
      const [historyError] = await Promise.all([
        historyErrorPromise,
        loadReviewQueue(),
        refreshStatistics(),
      ]);
      if (!historyError) {
        setLearningRefreshToken((currentToken) => currentToken + 1);
      } else {
        setMessage(`Lịch ôn đã cập nhật nhưng chưa lưu được lịch sử: ${getErrorMessage(historyError)}`);
      }
    } catch (error) {
      setMessage(getErrorMessage(error));
    } finally {
      setReviewing(false);
    }
  }

  function handleSpeak(vocabulary: Vocabulary) {
    if (speakingId === vocabulary.id) {
      stopPronunciation();
      setSpeakingId(null);
      return;
    }

    playPronunciation({
      word: vocabulary.word,
      audioUrl: vocabulary.audio_url,
      accent: pronunciationAccent,
      source: pronunciationSource,
      onStart: () => setSpeakingId(vocabulary.id),
      onEnd: () => setSpeakingId((current) => current === vocabulary.id ? null : current),
    });
  }

  function toggleReviewPanel() {
    if (reviewExpanded) {
      stopPronunciation();
      setSpeakingId(null);
    }
    setReviewExpanded((current) => !current);
  }

  const currentReview = dueItems[0];

  if (!isSupabaseConfigured) {
    return (
      <main className={CENTERED_SHELL_CLASS}>
        <section className="w-full max-w-[420px]" aria-labelledby="configuration-title">
        <span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">PERSONAL WORD BANK</span>
        <h1 className="mb-3 font-serif-display text-[28px]" id="configuration-title">English Vocabulary</h1>
        <div className="notice w-full rounded-[14px] border border-[#d9d3c3] bg-paper p-[18px] leading-relaxed shadow-card" role="status">
          Chưa cấu hình Supabase. Sao chép <code>.env.example</code> thành <code>.env</code>, sau đó điền URL và anon key.
        </div>
        </section>
      </main>
    );
  }

  if (loading) return <main className={CENTERED_SHELL_CLASS} aria-live="polite"><div className="flex items-center gap-2 text-sm font-semibold text-muted"><i className="size-4 animate-spin rounded-full border-2 border-[#d5dbd7] border-t-brand" aria-hidden="true" /><span>Đang tải…</span></div></main>;

  if (!session) {
    return (
      <main className={CENTERED_SHELL_CLASS}>
          <section className="auth-card w-full max-w-[420px] rounded-[14px] border border-[#d9d3c3] bg-paper p-[18px] shadow-card" aria-labelledby="auth-title">
          <span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">PERSONAL WORD BANK</span>
          <h1 className="mb-1 font-serif-display text-[28px]" id="auth-title">English Vocabulary</h1>
          <p className="muted mb-4 text-sm leading-relaxed text-muted">{authMode === "sign-in" ? "Đăng nhập để đồng bộ từ mới qua Supabase." : "Tạo tài khoản để bắt đầu xây dựng từ điển cá nhân."}</p>
          <div className="mb-4 grid grid-cols-2 rounded-[10px] bg-brand-soft p-1" role="tablist" aria-label="Tài khoản">
            <button className={`min-h-9 rounded-lg px-3 text-xs font-extrabold transition-colors ${authMode === "sign-in" ? "bg-paper text-brand shadow-sm" : "bg-transparent text-muted hover:text-brand"}`} type="button" role="tab" aria-selected={authMode === "sign-in"} disabled={authBusy} onClick={() => changeAuthMode("sign-in")}>Đăng nhập</button>
            <button className={`min-h-9 rounded-lg px-3 text-xs font-extrabold transition-colors ${authMode === "sign-up" ? "bg-paper text-brand shadow-sm" : "bg-transparent text-muted hover:text-brand"}`} type="button" role="tab" aria-selected={authMode === "sign-up"} disabled={authBusy} onClick={() => changeAuthMode("sign-up")}>Tạo tài khoản</button>
          </div>
          <form onSubmit={(event) => void handleAuth(event)}>
            <label className="mb-3 grid gap-1.5 text-xs font-bold text-[#536058]">Email<input className={AUTH_INPUT_CLASS} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="mb-3 grid gap-1.5 text-xs font-bold text-[#536058]">Mật khẩu<input className={AUTH_INPUT_CLASS} type="password" autoComplete={authMode === "sign-in" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {authMode === "sign-up" ? <label className="mb-3 grid gap-1.5 text-xs font-bold text-[#536058]">Xác nhận mật khẩu<input className={AUTH_INPUT_CLASS} type="password" autoComplete="new-password" minLength={6} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label> : null}
            {message ? <p className="error mb-3 rounded-lg bg-[#fee9e5] px-3 py-2.5 text-[13px] leading-relaxed text-danger" role="alert">{message}</p> : null}
            <button className={`${PRIMARY_BUTTON_CLASS} flex w-full items-center justify-center gap-2`} type="submit" disabled={authBusy}>
              {authBusy ? <i className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" /> : null}
              <span>{authBusy ? (authMode === "sign-in" ? "Đang đăng nhập…" : "Đang tạo tài khoản…") : (authMode === "sign-in" ? "Đăng nhập" : "Tạo tài khoản")}</span>
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className={SHELL_CLASS}>
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0"><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">PERSONAL WORD BANK</span><h1 className="mb-1 font-serif-display text-[28px] leading-tight">Từ vựng của tôi</h1></div>
        <button className="text-button shrink-0 rounded-lg bg-transparent p-1 text-[11px] font-bold text-[#7a4e3a] hover:bg-[#f1e7dc] hover:text-[#934b2f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" type="button" onClick={() => void supabase.auth.signOut()}>Đăng xuất</button>
      </header>

      {message ? <p className="error mt-3 mb-0 rounded-lg bg-[#fee9e5] px-3 py-2.5 text-[13px] leading-relaxed text-danger" role="alert">{message}</p> : null}

      <ProfilePanel email={session.user.email ?? "Tài khoản của tôi"} onSettingsChange={handleProfileSettingsChange} />

      <section className={`progress-dashboard collapsible-panel mt-[22px] rounded-2xl border border-line bg-[linear-gradient(145deg,#fffdf7,#f7f3e8)] p-4 shadow-[0_10px_30px_rgba(45,55,47,.07)]${progressExpanded ? " is-expanded" : ""}`} aria-labelledby="progress-title">
        <button className={`dashboard-heading collapsible-summary -m-4 flex min-h-[68px] w-[calc(100%+32px)] items-start justify-between gap-2.5 bg-transparent p-4 text-left text-[#34443a] hover:bg-[#f6f1e7]/80 hover:text-brand${progressExpanded ? " mb-0 rounded-t-[15px]" : " rounded-[15px]"}`} type="button" aria-expanded={progressExpanded} aria-controls="progress-content" onClick={() => setProgressExpanded((current) => !current)}>
          <div><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">LEARNING OVERVIEW</span><h2 className="mb-0 font-serif-display text-xl" id="progress-title">Tiến trình học</h2></div>
          <span className="collapsible-summary-meta flex shrink-0 items-center justify-end gap-2"><span className="week-badge whitespace-nowrap rounded-full bg-[#e4f1e9] px-2 py-[5px] text-[10px] font-extrabold text-brand">+{statistics.addedThisWeek} từ / 7 ngày</span><i className={`summary-caret text-lg not-italic leading-none text-[#888d88] transition-transform duration-200${progressExpanded ? " rotate-180" : ""}`} aria-hidden="true">⌄</i></span>
        </button>

        {progressExpanded ? <div className="collapsible-content -mx-4 -mb-4 animate-[panel-content-enter_.22s_ease-out_both] border-t border-[#d6d0c1]/70 px-4 pb-4" id="progress-content">
        <div className="progress-summary my-[18px] flex items-center gap-4 max-[380px]:gap-3">
          <div
            className="progress-ring grid size-[94px] shrink-0 basis-[94px] place-items-center rounded-full p-[9px] max-[380px]:size-[82px] max-[380px]:basis-[82px]"
            style={{ background: `conic-gradient(#2d7451 ${statistics.masteredPercentage}%, #e4e1d7 0)` }}
            aria-label={`${statistics.masteredPercentage}% từ đã thuộc`}
          >
            <div className="grid size-full place-content-center rounded-full bg-paper text-center"><strong className="font-serif-display text-2xl leading-none text-[#245c41]">{statistics.masteredPercentage}%</strong><span className="mt-1 text-[9px] font-[750] text-[#7a827c] uppercase">đã thuộc</span></div>
          </div>
          <div className="progress-copy min-w-0 flex-1">
            <strong className="mb-[5px] block text-[15px] text-[#26352c]">{statistics.masteredCount} / {statistics.total} từ</strong>
            <span className="block text-[11px] leading-[1.4] text-[#737c76]">{statistics.total === 0 ? "Hãy lưu từ đầu tiên để bắt đầu." : statistics.masteredPercentage >= 80 ? "Bạn đang tiến rất gần mục tiêu!" : "Tiếp tục chuyển từ sang trạng thái Đã thuộc."}</span>
            <div className="linear-progress mt-[11px] h-[7px] overflow-hidden rounded-full bg-[#e4e1d7]"><i className="block h-full rounded-[inherit] bg-[linear-gradient(90deg,#39775a,#62a477)] transition-[width] duration-300" style={{ width: `${statistics.masteredPercentage}%` }} /></div>
          </div>
        </div>

        <div className="stat-grid grid grid-cols-2 gap-2">
          {([
            ["Tổng số từ", statistics.total, "before:bg-[#7c897f]"],
            ["Từ mới", statistics.newCount, "is-new before:bg-[#c77a4d]"],
            ["Đang học", statistics.learningCount, "is-learning before:bg-[#d1a132]"],
            ["Đã thuộc", statistics.masteredCount, "is-mastered before:bg-[#39775a]"],
          ] as const).map(([label, value, accentClass]) => <div className={`stat-card relative flex min-h-[57px] items-center justify-between overflow-hidden rounded-[11px] border border-[#e2ddcf] bg-white/65 px-3 py-2.5 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:content-[''] ${accentClass}`} key={label}><span className="text-[10px] font-bold text-[#747c76]">{label}</span><strong className="font-serif-display text-[22px] text-[#27372e]">{value}</strong></div>)}
        </div>

        <div className="activity-chart mt-3.5 border-t border-[#e2ddcf] pt-3.5">
          <div className="chart-heading flex items-start justify-between gap-2"><div><strong className="block text-[11px] text-[#39473f]">Hoạt động 7 ngày</strong><span className="mt-0.5 block text-[9px] text-[#8a908b]">Số từ đã lưu mỗi ngày</span></div><b className="text-[10px] text-accent">Hôm nay +{statistics.addedToday}</b></div>
          <div className="chart-bars mt-2 grid h-[92px] grid-cols-7 items-end gap-1.5">
            {statistics.dailyActivity.map((day) => (
              <div className="chart-day grid h-full grid-rows-[16px_1fr_14px] items-end justify-items-center" key={day.key} title={`${day.label}: ${day.count} từ`}>
                <span className="text-[8px] font-bold text-[#7a817b]">{day.count}</span>
                <i className={`w-2.5 self-end rounded-t bg-[linear-gradient(#65a477,#39775a)]${day.count === 0 ? " is-empty bg-[#d9d8cf]" : ""}`} style={{ height: `${Math.max(7, (day.count / statistics.maxDaily) * 54)}px` }} />
                <small className="text-[8px] text-[#8a908b]">{day.label}</small>
              </div>
            ))}
          </div>
        </div>
        </div> : null}
      </section>

      <Suspense fallback={LAZY_PANEL_FALLBACK}>
        <LearningHistoryPanel refreshToken={learningRefreshToken} />
      </Suspense>

      <section className={`review-panel collapsible-panel mt-[18px] rounded-2xl border border-line bg-paper p-4 shadow-[0_9px_28px_rgba(45,55,47,.06)]${reviewExpanded ? " is-expanded" : ""}`} aria-labelledby="review-title">
        <button className={`review-heading collapsible-summary -m-4 flex min-h-[68px] w-[calc(100%+32px)] items-start justify-between gap-2.5 bg-transparent p-4 text-left text-[#34443a] hover:bg-[#f6f1e7]/80 hover:text-brand${reviewExpanded ? " rounded-t-[15px]" : " rounded-[15px]"}`} type="button" aria-expanded={reviewExpanded} aria-controls="review-content" onClick={toggleReviewPanel}>
          <div><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">SPACED REPETITION</span><h2 className="mb-0 font-serif-display text-xl" id="review-title">Từ cần ôn hôm nay</h2></div>
          <span className="collapsible-summary-meta flex shrink-0 items-center gap-2"><span className={`review-count whitespace-nowrap rounded-full px-[9px] py-[5px] text-[10px] font-[850]${dueTotal === 0 ? " is-done bg-[#e3f1e8] text-brand" : " bg-[#f5e6d8] text-[#a4502d]"}`}>{dueTotal === 0 ? "Hoàn tất" : `${dueTotal} từ`}</span><i className={`summary-caret text-lg not-italic leading-none text-[#888d88] transition-transform${reviewExpanded ? " rotate-180" : ""}`} aria-hidden="true">⌄</i></span>
        </button>

        {reviewExpanded ? <div className="collapsible-content -mx-4 -mb-4 animate-[panel-content-enter_.22s_ease-out_both] border-t border-[#d6d0c1]/70 px-4 pb-4" id="review-content">
        {loadingReviews && !currentReview ? <div className="review-loading flex min-h-[100px] items-center justify-center gap-2 text-[11px] text-[#747d77]"><i className="size-[15px] animate-spin rounded-full border-2 border-[#d5dbd7] border-t-[#39775a]" /><span>Đang chuẩn bị bài ôn…</span></div> : currentReview ? (
          <div className="review-card mt-[15px] rounded-[13px] border border-[#ded8ca] bg-[linear-gradient(145deg,#fff,#faf6ec)] p-[15px]">
            <div className="review-word-row flex items-center justify-between gap-2.5">
              <div><h3 className="mb-0.5 font-serif-display text-[27px]">{currentReview.word}</h3>{currentReview.phonetic ? <span className="text-xs text-[#7b827c]">{currentReview.phonetic}</span> : null}</div>
              <button className={`review-speaker grid min-h-[38px] w-[38px] place-items-center rounded-full p-0 transition-colors${speakingId === currentReview.id ? " is-speaking bg-brand text-white" : " bg-[#e6f1e9] text-brand hover:bg-brand hover:text-white"}`} type="button" aria-label={`Nghe phát âm ${currentReview.word}`} onClick={() => handleSpeak(currentReview)}>{speakingId === currentReview.id ? SPEAKING_ICON : SPEAKER_ICON}</button>
            </div>
            {currentReview.context_sentence ? <p className="review-context my-3 text-xs leading-[1.45] text-[#667068] italic">“{currentReview.context_sentence}”</p> : null}

            {!reviewRevealed ? (
              <button className="reveal-answer mt-2 min-h-[38px] w-full rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark" type="button" onClick={() => setReviewRevealed(true)}>Hiện nghĩa</button>
            ) : (
              <div className="review-answer mt-[13px] animate-[answer-enter_.2s_ease-out_both] border-t border-[#e8e2d5] pt-[13px]">
                <span className="mb-1 block text-[9px] font-[850] tracking-[.08em] text-[#8a8175] uppercase">Đáp án</span><strong className="block text-[17px] text-[#26352c]">{currentReview.meaning}</strong>
                {currentReview.example ? <p className="mt-[7px] text-[11px] leading-[1.4] text-[#68716b] italic">{currentReview.example}</p> : null}
                <div className="rating-grid mt-3.5 grid grid-cols-4 gap-1.5 max-[380px]:grid-cols-2">
                  <button className="rating-again grid min-h-[52px] place-content-center border border-[#efc8c1] bg-[#fcebe8] px-1 py-[7px] text-[#9d3f31] hover:-translate-y-px disabled:opacity-60" type="button" disabled={reviewing} onClick={() => void handleReview("again")}><strong className="block text-[11px]">Quên</strong><span className="mt-0.5 block text-[8px] font-[650] opacity-70">10 phút</span></button>
                  <button className="rating-hard grid min-h-[52px] place-content-center border border-[#ecd5b6] bg-[#faf0df] px-1 py-[7px] text-[#95622e] hover:-translate-y-px disabled:opacity-60" type="button" disabled={reviewing} onClick={() => void handleReview("hard")}><strong className="block text-[11px]">Khó</strong><span className="mt-0.5 block text-[8px] font-[650] opacity-70">chậm hơn</span></button>
                  <button className="rating-good grid min-h-[52px] place-content-center border border-[#bed8c8] bg-[#e9f3ec] px-1 py-[7px] text-brand hover:-translate-y-px disabled:opacity-60" type="button" disabled={reviewing} onClick={() => void handleReview("good")}><strong className="block text-[11px]">Nhớ</strong><span className="mt-0.5 block text-[8px] font-[650] opacity-70">đúng lịch</span></button>
                  <button className="rating-easy grid min-h-[52px] place-content-center border border-[#bcd3df] bg-[#e8f2f7] px-1 py-[7px] text-[#34677f] hover:-translate-y-px disabled:opacity-60" type="button" disabled={reviewing} onClick={() => void handleReview("easy")}><strong className="block text-[11px]">Dễ</strong><span className="mt-0.5 block text-[8px] font-[650] opacity-70">xa hơn</span></button>
                </div>
                {reviewing ? <div className="review-saving mt-2.5 flex items-center justify-center gap-2 text-[11px] text-[#747d77]"><i className="size-[15px] animate-spin rounded-full border-2 border-[#d5dbd7] border-t-[#39775a]" /> Đang lưu kết quả…</div> : null}
              </div>
            )}
            <div className="review-footer mt-3 flex justify-between gap-2 text-[9px] text-[#8a908b]"><span>Đã ôn {currentReview.review_count} lần</span><span>{currentReview.review_algorithm === "fsrs" ? "Đang dùng FSRS" : `FSRS sau ${Math.max(1, 3 - currentReview.review_count)} lượt`}</span></div>
          </div>
        ) : (
          <div className="review-complete mt-3.5 flex items-center gap-[11px] rounded-xl bg-[#eaf4ed] p-[13px]"><span className="grid size-[35px] shrink-0 place-items-center rounded-full bg-[#39775a] text-lg text-white">✓</span><div><strong className="text-xs text-brand">Đã hoàn thành hôm nay</strong><p className="mt-0.5 mb-0 text-[10px] text-[#6d776f]">Không còn từ nào đến hạn ôn.</p></div></div>
        )}
        </div> : null}
      </section>

      <Suspense fallback={LAZY_PANEL_FALLBACK}>
        <QuizPanel pronunciationAccent={pronunciationAccent} pronunciationSource={pronunciationSource} onActivityRecorded={() => setLearningRefreshToken((currentToken) => currentToken + 1)} />
      </Suspense>

      <section className="list-section mt-6">
        <div className="list-heading mb-2.5 flex items-end justify-between gap-3 max-[380px]:items-stretch max-[380px]:flex-col">
          <h2 className="mb-0 text-[17px]">Đang hiển thị <span className="text-accent">{groupedItems.visibleCount}/{queryTotal}</span></h2>
        </div>
        <div className="search-panel mb-[18px] rounded-[13px] border border-[#d9d3c3] bg-paper/75 p-3">
          <div className="search-box relative flex items-center">
            <svg className="pointer-events-none absolute left-[11px] size-[17px] fill-none stroke-[#788179] stroke-[1.8] [stroke-linecap:round]" aria-hidden="true" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>
            <input className="h-[42px] w-full rounded-[9px] border border-[#cec8b9] bg-white pr-[38px] pl-9 text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" aria-label="Tìm từ vựng" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm từ, nghĩa, IPA, ví dụ…" />
            {search ? <button className="absolute right-[5px] grid min-h-[30px] w-[30px] place-items-center rounded-full bg-transparent p-0 text-xl text-[#7b817c] hover:bg-[#eee9dc] hover:text-brand" type="button" aria-label="Xóa nội dung tìm kiếm" onClick={() => setSearch("")}>×</button> : null}
          </div>
          <div className="filter-row mt-2.5 grid grid-cols-2 gap-[9px] max-[380px]:grid-cols-1">
            <label className="m-0 grid gap-[5px] text-[11px] font-bold text-[#536058]">Trạng thái
              <select className="h-9 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] pr-7 text-xs text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
                <option value="all">Tất cả</option><option value="new">Mới</option><option value="learning">Đang học</option><option value="mastered">Đã thuộc</option>
              </select>
            </label>
            <label className="m-0 grid gap-[5px] text-[11px] font-bold text-[#536058]">Nhóm theo
              <select className="h-9 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] pr-7 text-xs text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" value={groupMode} onChange={(event) => setGroupMode(event.target.value as GroupMode)}>
                <option value="date">Ngày lưu</option><option value="status">Trạng thái</option><option value="letter">Chữ cái đầu</option><option value="collection">Collection</option>
              </select>
            </label>
            <label className="m-0 grid gap-[5px] text-[11px] font-bold text-[#536058]">Tag
              <select className="h-9 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] pr-7 text-xs text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}>
                <option value="">Tất cả tag</option>
                {tagSummaries.map((item) => <option value={item.tag} key={item.tag}>{item.tag} ({item.word_count})</option>)}
              </select>
            </label>
            <label className="m-0 grid gap-[5px] text-[11px] font-bold text-[#536058]">Collection
              <select className="h-9 w-full rounded-[9px] border border-[#cec8b9] bg-white px-[11px] pr-7 text-xs text-ink outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" value={collectionFilter} onChange={(event) => setCollectionFilter(event.target.value)}>
                <option value="">Tất cả collection</option>
                {collections.map((collection) => <option value={collection.id} key={collection.id}>{collection.name}</option>)}
              </select>
            </label>
          </div>
          <div className="collection-manager mt-2.5 grid gap-[7px] border-t border-[#e3ddd0] pt-2.5">
            <form className="grid grid-cols-[1fr_auto] gap-[7px]" onSubmit={handleCreateCollection}><input className="h-9 min-w-0 rounded-[9px] border border-[#cec8b9] bg-white px-[11px] text-[11px] outline-none focus:border-[#397154] focus:ring-3 focus:ring-[#397154]/10" maxLength={60} value={collectionNameDraft} onChange={(event) => setCollectionNameDraft(event.target.value)} placeholder="Tạo collection mới…" aria-label="Tên collection mới" /><button className="min-h-9 whitespace-nowrap rounded-[9px] bg-brand px-[11px] text-[10px] font-[750] text-white hover:bg-brand-dark disabled:opacity-60" type="submit" disabled={savingCollection || !collectionNameDraft.trim()}>{savingCollection ? "Đang tạo…" : "+ Tạo"}</button></form>
            {collectionFilter ? <button className="delete-collection min-h-7 justify-self-end rounded-lg bg-transparent px-2 text-[9px] text-[#a04d38] hover:bg-[#f8e8e3] hover:text-[#913f2c]" type="button" onClick={() => void handleDeleteCollection()}>Xóa collection đang chọn</button> : null}
          </div>
          {loadingResults ? <div className="query-loading mt-[9px] flex items-center gap-[7px] text-[10px] font-bold text-[#66736b]"><i className="size-[13px] animate-spin rounded-full border-2 border-[#d5dbd7] border-t-[#39775a]" /><span>Đang tìm trên Supabase…</span></div> : null}
        </div>
        {items.length === 0 && !loadingResults ? <p className="empty empty-results rounded-xl border border-dashed border-[#d3ccbd] px-2.5 py-6 text-center text-[#6d756f]">{debouncedSearch || statusFilter !== "all" || tagFilter || collectionFilter ? "Không tìm thấy từ vựng phù hợp." : "Chưa có từ vựng nào."}</p> : null}
        <div
          className="word-list virtual-word-list relative w-full"
          ref={virtualListRef}
          style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
        >
          {virtualItems.map((virtualRow) => {
            const row = virtualRows[virtualRow.index];
            return (
              <div
                className={`virtual-word-row absolute top-0 left-0 w-full${row?.type === "group" ? " is-group py-2" : row?.type === "word" ? " is-word pb-2.5" : " is-footer"}`}
                data-index={virtualRow.index}
                key={virtualRow.key}
                ref={rowVirtualizer.measureElement}
                style={{ transform: `translateY(${virtualRow.start - rowVirtualizer.options.scrollMargin}px)` }}
              >
                {row?.type === "group" ? (
                  <div className="group-heading mx-auto flex w-full max-w-[680px] items-center gap-2 px-[3px] after:h-px after:flex-1 after:bg-[#d9d3c3] after:content-['']"><h3 className="m-0 text-xs font-extrabold tracking-[.04em] text-[#4c5850] uppercase">{row.label}</h3><span className="order-2 grid h-[23px] min-w-[23px] place-items-center rounded-full bg-[#e7e2d5] px-1.5 text-[11px] font-extrabold text-[#6b716c]">{row.count}</span></div>
                ) : row?.type === "word" ? (
                  <article className="word-card mx-auto w-full max-w-[680px] rounded-[14px] border border-[#d9d3c3] bg-paper p-[15px] shadow-[0_8px_28px_rgba(45,55,47,.06)] max-[360px]:p-3 min-[600px]:rounded-2xl min-[600px]:p-[18px]">
                    <div className="word-title flex items-center justify-between gap-3 max-[360px]:items-start max-[360px]:gap-2">
                      <div className="min-w-0 flex-1"><h3 className="mb-0.5 font-serif-display text-[21px] [overflow-wrap:anywhere] max-[360px]:text-[19px] min-[600px]:text-[23px]">{row.item.word}</h3>{row.item.phonetic ? <span className="text-xs text-[#798078]">{row.item.phonetic}</span> : null}</div>
                      <div className="word-actions flex shrink-0 items-center gap-[3px] max-[360px]:gap-0">
                        <button className="icon-button edit-word grid min-h-8 w-8 place-items-center rounded-full bg-transparent p-1 text-[#6d756f] hover:bg-[#eee9dc] hover:text-brand" type="button" title={`Chỉnh sửa ${row.item.word}`} aria-label={`Chỉnh sửa ${row.item.word}`} onClick={() => openEditor(row.item)}>{EDIT_ICON}</button>
                        <button
                          className={`icon-button speaker grid min-h-8 w-8 place-items-center rounded-full p-1${speakingId === row.item.id ? " is-speaking bg-brand text-white" : " bg-transparent text-brand hover:bg-[#eee9dc]"}`}
                          type="button"
                          title={speakingId === row.item.id ? `Dừng đọc ${row.item.word}` : `Nghe phát âm ${row.item.word}`}
                          aria-label={speakingId === row.item.id ? `Dừng đọc ${row.item.word}` : `Nghe phát âm ${row.item.word}`}
                          aria-pressed={speakingId === row.item.id}
                          onClick={() => handleSpeak(row.item)}
                        >
                          {speakingId === row.item.id ? SPEAKING_ICON : SPEAKER_ICON}
                        </button>
                        <button className="icon-button delete grid min-h-8 w-8 place-items-center rounded-full bg-transparent p-1 text-[22px] text-[#7a4e3a] hover:bg-[#fee9e5] hover:text-[#a23c2b]" type="button" aria-label={`Xóa ${row.item.word}`} onClick={() => void handleDelete(row.item.id)}>×</button>
                      </div>
                    </div>
                    <p className="meaning my-2.5 font-[650] [overflow-wrap:anywhere] min-[600px]:text-[15px]">{row.item.meaning}</p>
                    {row.item.collection || row.item.tags.length > 0 ? <div className="word-taxonomy -mt-0.5 mb-2.5 flex flex-wrap gap-[5px]">{row.item.collection ? <span className="collection-chip inline-flex min-h-6 items-center rounded-full bg-[#f4e9df] px-2 text-[9px] font-extrabold text-[#9a5837]">▣ {row.item.collection.name}</span> : null}{row.item.tags.map((tag) => <button className="inline-flex min-h-6 items-center rounded-full bg-[#edf3ef] px-2 text-[9px] font-extrabold text-[#397154] hover:bg-[#dcebe1] hover:text-[#245c41]" type="button" key={tag} onClick={() => setTagFilter(tag)}>#{tag}</button>)}</div> : null}
                    {row.item.example ? <blockquote className="example-quote my-2.5 border-l-3 border-[#d59b76] pl-2.5 text-[13px] text-[#626a64] italic [overflow-wrap:anywhere]">{row.item.example}</blockquote> : null}
                    {row.item.context_sentence ? <div className="context-box mt-2.5 rounded-[9px] bg-[#f2eee3] px-[11px] py-2.5"><span className="mb-1 block text-[9px] font-[850] tracking-[.06em] text-[#7a817b] uppercase">Ngữ cảnh đã lưu</span><p className="m-0 text-xs leading-[1.45] text-[#4d5851] [overflow-wrap:anywhere]">{row.item.context_sentence}</p></div> : null}
                    {row.item.notes ? <div className="word-notes mt-2.5 rounded-[9px] bg-[#eef4ef] px-[11px] py-2.5"><span className="mb-1 block text-[9px] font-[850] tracking-[.06em] text-[#7a817b] uppercase">Ghi chú</span><p className="m-0 text-xs leading-[1.45] text-[#4d5851] [overflow-wrap:anywhere]">{row.item.notes}</p></div> : null}
                    <div className="card-footer mt-3 border-t border-[#ebe6da] pt-2.5">
                      <select className="h-8 w-auto rounded-[9px] border border-[#cec8b9] bg-white px-[11px] text-xs text-ink outline-none focus:border-[#397154] max-[360px]:w-full" aria-label={`Trạng thái của ${row.item.word}`} value={row.item.status} onChange={(event) => void handleStatus(row.item.id, event.target.value as VocabularyStatus)}>
                        <option value="new">Mới</option><option value="learning">Đang học</option><option value="mastered">Đã thuộc</option>
                      </select>
                    </div>
                  </article>
                ) : (
                  <div className="load-more-sentinel mx-auto flex min-h-[58px] w-full max-w-[680px] items-center justify-center gap-[9px] text-[11px] text-[#858b86]" aria-live="polite">
                    {loadingMore ? <><i className="size-[17px] animate-spin rounded-full border-2 border-[#d4d9d5] border-t-[#39775a]" /><span>Đang tải thêm từ vựng…</span></> : null}
                    {hasMore && !loadingMore ? <span>Cuộn xuống để tải thêm…</span> : null}
                    {!hasMore ? <span>{groupedItems.visibleCount === 0 ? "Không tìm thấy từ vựng phù hợp." : `Đã hiển thị hết ${queryTotal} từ.`}</span> : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {editingItem && editDraft ? (
        <div className="edit-overlay fixed inset-0 z-[1000] grid place-items-center bg-[rgba(24,33,28,.48)] p-3.5 backdrop-blur-[4px]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
          <section className="edit-dialog max-h-[calc(100vh-28px)] w-[min(520px,100%)] animate-[dialog-enter_.2s_cubic-bezier(.2,.85,.25,1)_both] overflow-y-auto rounded-2xl border border-[#d7d0c1] bg-paper p-[18px] shadow-[0_22px_60px_rgba(20,31,25,.28)]" ref={editDialogRef} role="dialog" aria-modal="true" aria-labelledby="edit-dialog-title" tabIndex={-1}>
            <div className="edit-dialog-heading mb-4 flex items-start justify-between gap-2.5">
              <div><span className="eyebrow mb-1.5 block text-[10px] font-extrabold tracking-[.14em] text-accent">EDIT VOCABULARY</span><h2 className="mb-0 font-serif-display text-[22px]" id="edit-dialog-title">Chỉnh sửa từ</h2></div>
              <button className="dialog-close grid min-h-[34px] w-[34px] place-items-center rounded-full bg-transparent p-0 text-[23px] text-[#747c76] hover:bg-[#eee9dc] hover:text-brand" type="button" aria-label="Đóng" onClick={closeEditor}>×</button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className="edit-field-grid grid grid-cols-[1.2fr_1fr] gap-[9px] max-[380px]:grid-cols-1 max-[380px]:gap-0">
                <label className={EDIT_LABEL_CLASS}>Từ vựng *<input className={EDIT_INPUT_CLASS} required maxLength={120} value={editDraft.word} onChange={(event) => updateEditDraft("word", event.target.value)} /></label>
                <label className={EDIT_LABEL_CLASS}>Phiên âm<input className={EDIT_INPUT_CLASS} value={editDraft.phonetic ?? ""} onChange={(event) => updateEditDraft("phonetic", event.target.value)} /></label>
              </div>
              <label className={EDIT_LABEL_CLASS}>Nghĩa / định nghĩa *<textarea className={EDIT_TEXTAREA_CLASS} required maxLength={500} value={editDraft.meaning} onChange={(event) => updateEditDraft("meaning", event.target.value)} /></label>
              <label className={EDIT_LABEL_CLASS}>Câu ví dụ<textarea className={EDIT_TEXTAREA_CLASS} value={editDraft.example ?? ""} onChange={(event) => updateEditDraft("example", event.target.value)} /></label>
              <label className={EDIT_LABEL_CLASS}>Ngữ cảnh từ trang web<textarea className={EDIT_TEXTAREA_CLASS} value={editDraft.context_sentence ?? ""} onChange={(event) => updateEditDraft("context_sentence", event.target.value)} /></label>
              <label className={EDIT_LABEL_CLASS}>Ghi chú cá nhân<textarea className={EDIT_TEXTAREA_CLASS} value={editDraft.notes ?? ""} onChange={(event) => updateEditDraft("notes", event.target.value)} placeholder="Mẹo ghi nhớ, cách dùng, collocation…" /></label>
              <label className={EDIT_LABEL_CLASS}>Tags<input className={EDIT_INPUT_CLASS} value={editTagsDraft} onChange={(event) => setEditTagsDraft(event.target.value)} placeholder="IELTS, TOEIC, Work, Technology…" /><small className="field-hint text-[9px] font-semibold text-[#8a908b]">Phân tách bằng dấu phẩy, tối đa 12 tag.</small></label>
              <label className={EDIT_LABEL_CLASS}>Collection<select className={EDIT_INPUT_CLASS} value={editDraft.collection_id ?? ""} onChange={(event) => setEditDraft((current) => current ? { ...current, collection_id: event.target.value || null } : current)}><option value="">Chưa có collection</option>{collections.map((collection) => <option value={collection.id} key={collection.id}>{collection.name}</option>)}</select></label>
              {editingItem.source_url ? <div className="edit-source mt-0.5 mb-3.5 grid gap-1"><span className="text-[10px] font-extrabold text-[#7a817b] uppercase">Nguồn</span><a className="truncate text-[11px] text-[#397154]" href={editingItem.source_url} target="_blank" rel="noreferrer">{editingItem.source_title || editingItem.source_domain || editingItem.source_url}</a></div> : null}
              {editError ? <p className="error rounded-lg bg-[#fee9e5] px-3 py-2.5 text-[13px] text-[#a23c2b]" role="alert">{editError}</p> : null}
              <div className="dialog-actions mt-4 flex justify-end gap-[9px]"><button className="secondary min-h-[38px] rounded-[9px] border border-brand bg-transparent px-[14px] font-[750] text-brand hover:bg-[#edf5ef] disabled:opacity-60" type="button" onClick={closeEditor} disabled={savingEdit}>Hủy</button><button className="min-h-[38px] rounded-[9px] bg-brand px-[14px] font-[750] text-white hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60" type="submit" disabled={savingEdit}>{savingEdit ? "Đang lưu…" : "Lưu thay đổi"}</button></div>
            </form>
          </section>
        </div>
      ) : null}
    </main>
  );
}
