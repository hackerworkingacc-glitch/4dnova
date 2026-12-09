import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  NotebookPen,
  Plus,
  Search,
  ChevronLeft,
  CalendarClock,
  Bell,
  BellOff,
  Trash2,
  Cloud,
  ShieldAlert,
  RotateCcw,
  Loader2,
  X
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { isInAppWebView, normalizeNoteNum } from '../utils/notesStorage';
import { downloadDrawReminderIcs } from '../utils/icsReminder';
import { NoteNumberInsights } from '../components/NoteNumberInsights';
import { NotebookBackupModal } from '../components/NotebookBackupModal';

function formatNoteTime(ts: number, isZh: boolean): string {
  try {
    return new Date(ts).toLocaleDateString(isZh ? 'zh-CN' : 'en-US', {
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return '';
  }
}

export const NotesPage: React.FC = () => {
  const { isZh, t } = useLanguage();
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const [inlineErr, setInlineErr] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopLg(e.matches);
    setIsDesktopLg(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const {
    notes,
    meta,
    loaded,
    syncing,
    syncError,
    unackedMatches,
    browserNotifyOn,
    createNote,
    updateNote,
    deleteNote,
    acknowledgeMatchesForNote,
    linkGoogle,
    toggleBrowserNotifications
  } = useNotes();

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('id'));
  const [mobileView, setMobileView] = useState<'list' | 'detail'>(() =>
    searchParams.get('id') ? 'detail' : 'list'
  );
  const [query, setQuery] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [backupModal, setBackupModal] = useState<{ open: boolean; tab: 'backup' | 'restore' }>({
    open: false,
    tab: 'backup'
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saveTick, setSaveTick] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [googleBusy, setGoogleBusy] = useState(false);

  // Controlled draft fields for current note (debounced 300ms auto-save)
  const [draftNum, setDraftNum] = useState('');
  const [draftMemo, setDraftMemo] = useState('');
  const draftTimerRef = useRef<number | null>(null);
  const loadedNoteIdRef = useRef<string | null>(null);
  const numInputRef = useRef<HTMLInputElement>(null);

  const urlNoteId = searchParams.get('id');
  useEffect(() => {
    if (urlNoteId && notes.some((n) => n.id === urlNoteId)) {
      setSelectedId(urlNoteId);
      setMobileView('detail');
    }
  }, [urlNoteId, notes]);

  // Pre-select newest note for desktop split pane without leaving mobile list view
  useEffect(() => {
    if (loaded && isDesktopLg && !selectedId && notes.length > 0) {
      setSelectedId(notes[0].id);
    }
  }, [loaded, isDesktopLg, selectedId, notes]);

  // Keep selectedId pointing to a valid note on desktop when list changes
  const activeNote = useMemo(() => {
    if (selectedId) {
      const found = notes.find((n) => n.id === selectedId);
      if (found) return found;
    }
    return null;
  }, [notes, selectedId]);

  const isDetailVisible = Boolean(activeNote && (isDesktopLg || mobileView === 'detail'));

  useEffect(() => {
    if (!activeNote) {
      loadedNoteIdRef.current = null;
      setDraftNum('');
      setDraftMemo('');
      return;
    }
    if (loadedNoteIdRef.current !== activeNote.id) {
      loadedNoteIdRef.current = activeNote.id;
      setDraftNum(activeNote.num);
      setDraftMemo(activeNote.note);
      setSaveTick('idle');
      setConfirmDeleteId(null);
    }
  }, [activeNote]);

  // Acknowledge live matches ONLY when the detail view for that note is actually visible
  useEffect(() => {
    if (activeNote && isDetailVisible) {
      acknowledgeMatchesForNote(activeNote.id);
    }
  }, [activeNote, isDetailVisible, acknowledgeMatchesForNote]);

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
    };
  }, []);

  const flushDraft = (noteId: string, nextNum: string, nextMemo: string) => {
    if (draftTimerRef.current) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    updateNote(noteId, { num: nextNum, note: nextMemo });
    setSaveTick('saved');
  };

  const scheduleDraftSave = (noteId: string, nextNum: string, nextMemo: string) => {
    setSaveTick('saving');
    if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(() => {
      updateNote(noteId, { num: nextNum, note: nextMemo });
      setSaveTick('saved');
    }, 300);
  };

  const handleSelectNote = (id: string) => {
    if (activeNote && loadedNoteIdRef.current === activeNote.id) {
      if (draftNum !== activeNote.num || draftMemo.trim() !== activeNote.note) {
        flushDraft(activeNote.id, draftNum, draftMemo);
      }
    }
    setSelectedId(id);
    setMobileView('detail');
    setSearchParams({ id }, { replace: true });
  };

  const handleCreateNote = () => {
    if (activeNote && loadedNoteIdRef.current === activeNote.id) {
      if (draftNum !== activeNote.num || draftMemo.trim() !== activeNote.note) {
        flushDraft(activeNote.id, draftNum, draftMemo);
      }
    }
    const id = createNote({ num: '', note: '' });
    setSelectedId(id);
    setMobileView('detail');
    setSearchParams({ id }, { replace: true });
    window.setTimeout(() => numInputRef.current?.focus(), 40);
  };

  const handleBackToList = () => {
    if (activeNote && loadedNoteIdRef.current === activeNote.id) {
      if (draftNum !== activeNote.num || draftMemo.trim() !== activeNote.note) {
        flushDraft(activeNote.id, draftNum, draftMemo);
      }
    }
    setMobileView('list');
    setSearchParams({}, { replace: true });
  };

  const handleDeleteNote = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
    deleteNote(id);
    setConfirmDeleteId(null);
    const remaining = notes.filter((n) => n.id !== id);
    if (isDesktopLg && remaining.length > 0) {
      setSelectedId(remaining[0].id);
      setSearchParams({ id: remaining[0].id }, { replace: true });
    } else {
      setSelectedId(null);
      setMobileView('list');
      setSearchParams({}, { replace: true });
    }
  };

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.num.includes(q) || n.note.toLowerCase().includes(q)
    );
  }, [notes, query]);

  const unackedNoteIds = useMemo(
    () => new Set(unackedMatches.map((m) => m.noteId)),
    [unackedMatches]
  );

  const showUsageGatedBackupBanner =
    loaded && notes.length >= 1 && !meta.backupAcked && !bannerDismissed;
  const inWebView = useMemo(() => isInAppWebView(), []);

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 pt-4 pb-8 sm:space-y-5 sm:px-6 sm:pt-6">
      {/* Header Card */}
      <section className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <NotebookPen className="h-5 w-5 shrink-0 text-[#C89B3C]" />
            <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
              {t('My 4D Notes', '心水笔记')}
            </h1>
            <span className="inline-flex shrink-0 items-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold text-[#4B5563]">
              {notes.length} {t('notes', '条')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {notes.length >= 1 ? (
              <button
                type="button"
                onClick={() => setBackupModal({ open: true, tab: 'backup' })}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  meta.backupAcked
                    ? 'border-[#C89B3C]/40 bg-[#FBF5E6] text-[#4A3C22] hover:bg-[#F3E7C8]'
                    : 'border-[#E5DFD2] bg-[#FAF8F4] text-[#4B5563] hover:border-[#C89B3C]'
                }`}
              >
                {syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9A7020]" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-[#9A7020]" />
                )}
                <span>
                  {syncError
                    ? t('Sync pending', '待重连同步')
                    : meta.backupAcked
                      ? t('Auto-synced', '云端已同步')
                      : t('Local only', '仅本机保存')}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setBackupModal({ open: true, tab: 'restore' })}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold text-[#374151] transition hover:border-[#C89B3C] hover:bg-[#FAF8F4]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#9A7020]" />
                <span>{t('Restore Notes', '恢复旧笔记')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCreateNote}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F1218] px-3.5 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>{t('New Note', '记新号码')}</span>
            </button>
          </div>
        </div>

        {/* Search Filter (when >= 4 notes) */}
        {notes.length >= 4 && (
          <div className="relative mt-3 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Filter by number or memo...', '搜寻号码或备注...')}
              className="h-10 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] pr-3 pl-9 text-xs text-[#111827] placeholder:text-[#6B7280] focus:border-[#C89B3C] focus:bg-white focus:outline-none sm:text-sm"
            />
          </div>
        )}

        {/* Usage-Gated Backup Banner (NEVER shown on empty notebook or after acked) */}
        {showUsageGatedBackupBanner && (
          <div className="mt-3.5 flex flex-col gap-2.5 rounded-xl border border-[#C89B3C]/45 bg-[#FBF5E6]/85 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 text-xs leading-relaxed text-[#4A3C22] sm:text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#9A7020]" />
              <span>
                {t(
                  'Notes are currently stored on this device only. Protect once with a Recovery Card — future notes sync automatically.',
                  '笔记目前仅保存在本机。保存一次专属恢复卡即可防丢——之后新增或修改会自动同步，无需重复存图。'
                )}
              </span>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBackupModal({ open: true, tab: 'backup' })}
                className="h-9 rounded-xl bg-[#0F1218] px-3 text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433]"
              >
                {t('Save Recovery Card', '保存恢复卡')}
              </button>
              <button
                type="button"
                disabled={googleBusy}
                onClick={async () => {
                  setGoogleBusy(true);
                  setInlineErr(null);
                  try {
                    await linkGoogle();
                  } catch {
                    setInlineErr(
                      t(
                        'Google sign-in was cancelled or failed. You can save a Recovery Card instead.',
                        'Google 登录已取消或暂不可用，你可以改用「保存恢复卡」。'
                      )
                    );
                  } finally {
                    setGoogleBusy(false);
                  }
                }}
                className="h-9 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold text-[#111827] transition hover:bg-[#FAF8F4] disabled:opacity-50"
              >
                {googleBusy ? t('Connecting...', '连接中...') : t('Google Sync', 'Google 同步')}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#6B7280] hover:bg-black/5 hover:text-[#111827]"
                aria-label={t('Remind later', '稍后提醒')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {inlineErr && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
            <span>{inlineErr}</span>
            <button
              type="button"
              onClick={() => setInlineErr(null)}
              className="rounded-lg p-1 hover:bg-red-100"
              aria-label={t('Dismiss', '关闭')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Soft In-App WebView Hint */}
        {inWebView && notes.length >= 1 && !meta.backupAcked && (
          <p className="mt-2.5 text-xs font-medium text-[#6B7280]">
            {t(
              'Tip: You are using an in-app browser (WhatsApp/WeChat). Save a Recovery Card or open in Safari/Chrome so notes stay safe.',
              '提示：当前在聊天内置浏览器中打开，建议保存恢复卡或改用 Safari / Chrome 打开，避免缓存被清理。'
            )}
          </p>
        )}
      </section>

      {/* Main Content */}
      {!loaded ? (
        <div className="h-44 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white/80" />
      ) : notes.length === 0 ? (
        <section className="rounded-2xl border border-[#E5DFD2] bg-white px-4 py-12 text-center shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
          <NotebookPen className="mx-auto mb-3 h-10 w-10 text-[#C89B3C]" />
          <h2 className="text-base font-extrabold text-[#111827] sm:text-lg">
            {t('Capture lucky numbers in 5 seconds', '5 秒记下你的灵感号码')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#4B5563] sm:text-sm">
            {t(
              'Jot down a car plate, dream number, or birthday — no login required. Instant Dream Dictionary and 42-year history load automatically.',
              '无需登录，随手记下车牌、梦境号码或生日备忘；填入 4 位数即自动关联南洋万字图与 42 年开彩战绩。'
            )}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateNote}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F1218] px-5 text-sm font-bold text-[#F0CB75] transition hover:bg-[#1E2433]"
            >
              <Plus className="h-4 w-4" />
              <span>{t('Write First Note', '记下第一条号码')}</span>
            </button>
            <button
              type="button"
              onClick={() => setBackupModal({ open: true, tab: 'restore' })}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5DFD2] bg-white px-4 text-sm font-bold text-[#374151] transition hover:border-[#C89B3C] hover:bg-[#FAF8F4]"
            >
              <RotateCcw className="h-4 w-4 text-[#9A7020]" />
              <span>{t('Restore from Photo', '相册恢复笔记')}</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-5">
          {/* Index List (Apple Notes Style) */}
          <aside
            className={`rounded-2xl border border-[#E5DFD2] bg-white p-2 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] lg:block lg:max-h-[74vh] lg:overflow-y-auto ${
              mobileView === 'detail' && activeNote ? 'hidden' : 'block'
            }`}
          >
            {filteredNotes.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs font-medium text-[#6B7280]">
                {t('No matching notes.', '没有找到匹配的笔记。')}
              </div>
            ) : (
              <div className="divide-y divide-[#F1EDE4]">
                {filteredNotes.map((item) => {
                  const isActive = activeNote?.id === item.id;
                  const hasMatch = unackedNoteIds.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNote(item.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        isActive
                          ? 'bg-[#FBF5E6] ring-1 ring-[#C89B3C]/40'
                          : 'hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-base font-extrabold tracking-wider text-[#0F1218]">
                            {item.num || '----'}
                          </span>
                          {item.boxEnabled && (
                            <span className="rounded-md bg-[#F1EDE4] px-1.5 py-0.5 text-xs font-bold text-[#9A7020]">
                              {t('Box', '包字')}
                            </span>
                          )}
                          {hasMatch && (
                            <span className="h-2 w-2 rounded-full bg-[#C89B3C]" />
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-xs font-medium text-[#4B5563]">
                          {item.note || t('No memo', '暂无备注')}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-[#6B7280]">
                        {formatNoteTime(item.updatedAt, isZh)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Note Detail & Live Insights */}
          <section
            className={`space-y-4 lg:block ${
              mobileView === 'list' && !activeNote ? 'hidden' : 'block'
            } ${mobileView === 'list' && activeNote ? 'hidden lg:block' : ''}`}
          >
            {!activeNote ? (
              <div className="hidden rounded-2xl border border-[#E5DFD2] bg-white px-6 py-16 text-center text-sm font-medium text-[#6B7280] lg:block">
                {t('Select a note from the list or tap New Note.', '从左侧选择一条笔记，或点击「记新号码」。')}
              </div>
            ) : (
              <div className="space-y-4 rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                {/* Mobile Back + Auto-save Status */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 text-xs font-bold text-[#374151] lg:hidden"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{t('All Notes', '全部笔记')}</span>
                  </button>

                  <div className="ml-auto flex items-center gap-2 text-xs font-semibold text-[#6B7280]">
                    {saveTick === 'saving' && <span>{t('Saving...', '保存中...')}</span>}
                    {saveTick === 'saved' && (
                      <span className="text-[#9A7020]">{t('Saved', '已自动保存')}</span>
                    )}
                  </div>
                </div>

                {/* Minimalist 2-Field Editor */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                  <div>
                    <label
                      htmlFor="note-4d-input"
                      className="mb-1 block text-xs font-bold tracking-wider text-[#6B7280] uppercase"
                    >
                      {t('4D Number', '万字号码')}
                    </label>
                    <input
                      ref={numInputRef}
                      id="note-4d-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={draftNum}
                      onChange={(e) => {
                        const clean = normalizeNoteNum(e.target.value);
                        setDraftNum(clean);
                        scheduleDraftSave(activeNote.id, clean, draftMemo);
                      }}
                      onBlur={() => flushDraft(activeNote.id, draftNum, draftMemo)}
                      placeholder="8842"
                      className="font-mono-num h-12 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 text-2xl font-extrabold tracking-[0.18em] text-[#0F1218] placeholder:text-[#9CA3AF] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="note-memo-input"
                      className="mb-1 block text-xs font-bold tracking-wider text-[#6B7280] uppercase"
                    >
                      {t('Memo / Source', '备注 / 灵感来源')}
                    </label>
                    <textarea
                      id="note-memo-input"
                      rows={2}
                      maxLength={500}
                      value={draftMemo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftMemo(val);
                        scheduleDraftSave(activeNote.id, draftNum, val);
                      }}
                      onBlur={() => flushDraft(activeNote.id, draftNum, draftMemo)}
                      placeholder={t(
                        'e.g. Dreamt of golden snake / Car plate at junction',
                        '例如：昨晚梦到金色大蛇 / 路口看到的车牌'
                      )}
                      className="w-full resize-y rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm leading-relaxed text-[#111827] placeholder:text-[#6B7280] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Inline Utility Toolbar (Zero Exit Popups) */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#F1EDE4] py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Box Match Switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={activeNote.boxEnabled}
                      onClick={() =>
                        updateNote(activeNote.id, { boxEnabled: !activeNote.boxEnabled })
                      }
                      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition ${
                        activeNote.boxEnabled
                          ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                          : 'border-[#E5DFD2] bg-white text-[#6B7280]'
                      }`}
                    >
                      <span>{t('Box Match', '包字/跳字比对')}</span>
                      <span
                        className={`inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                          activeNote.boxEnabled ? 'bg-[#C89B3C]' : 'bg-gray-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                            activeNote.boxEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                          }`}
                        />
                      </span>
                    </button>

                    {/* Inline .ics Draw Calendar Reminder */}
                    <button
                      type="button"
                      onClick={() =>
                        downloadDrawReminderIcs({
                          noteNum: draftNum,
                          memo: draftMemo,
                          isZh
                        })
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E5DFD2] bg-white px-3 text-xs font-bold text-[#374151] transition hover:border-[#C89B3C] hover:bg-[#FAF8F4]"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-[#9A7020]" />
                      <span>{t('Draw Alarm (.ics)', '添加开彩日历闹钟')}</span>
                    </button>

                    {/* Optional Browser Live Alert Toggle */}
                    {typeof Notification !== 'undefined' && (
                      <button
                        type="button"
                        onClick={() => void toggleBrowserNotifications()}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                          browserNotifyOn
                            ? 'border-[#C89B3C]/50 bg-[#FBF5E6] text-[#4A3C22]'
                            : 'border-[#E5DFD2] bg-white text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        {browserNotifyOn ? (
                          <Bell className="h-3.5 w-3.5 text-[#9A7020]" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {browserNotifyOn
                            ? t('Alerts On', '桌面提醒已开')
                            : t('Live Alerts', '开启网页提醒')}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Delete with Inline Confirm */}
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(activeNote.id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                      confirmDeleteId === activeNote.id
                        ? 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                        : 'border-[#E5DFD2] bg-white text-[#6B7280] hover:border-red-200 hover:text-red-700'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {confirmDeleteId === activeNote.id
                        ? t('Confirm Delete?', '确认删除？')
                        : t('Delete', '删除')}
                    </span>
                  </button>
                </div>

                {/* Instant Dream Dictionary + 42-Year History */}
                <NoteNumberInsights num={draftNum} />
              </div>
            )}
          </section>
        </div>
      )}

      <NotebookBackupModal
        open={backupModal.open}
        initialTab={backupModal.tab}
        onClose={() => setBackupModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

export default NotesPage;
