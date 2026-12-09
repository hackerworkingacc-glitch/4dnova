import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  NotebookPen,
  Plus,
  Search,
  ChevronLeft,
  Bell,
  BellOff,
  BellRing,
  Trash2,
  Save,
  Check,
  X
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNotes } from '../context/NotesContext';
import { normalizeNoteNum } from '../utils/notesStorage';
import { formatDrawDate } from '../utils/dateFormat';
import { DEFAULT_SPECIAL_DRAWS, getNextDrawInfo, type SpecialDrawEntry } from '../utils/drawSchedule';
import { loadSpecialDraws } from '../utils/staticData';
import { NoteNumberInsights } from '../components/NoteNumberInsights';
import { NotebookBackupModal, type BackupModalMode } from '../components/NotebookBackupModal';
import { DrawReminderView } from '../components/DrawReminderView';
import type { NoteReminder } from '../types/notes';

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
  const [specialDraws, setSpecialDraws] = useState<SpecialDrawEntry[]>(DEFAULT_SPECIAL_DRAWS);

  useEffect(() => {
    loadSpecialDraws().then(setSpecialDraws).catch(() => {});
  }, []);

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
    syncError,
    unackedMatches,
    createNote,
    updateNote,
    deleteNote,
    acknowledgeMatchesForNote
  } = useNotes();

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('id'));
  const [mobileView, setMobileView] = useState<'list' | 'detail'>(() =>
    searchParams.get('id') ? 'detail' : 'list'
  );
  const [query, setQuery] = useState('');
  const [backupModal, setBackupModal] = useState<{ open: boolean; mode: BackupModalMode }>({
    open: false,
    mode: 'prompt'
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savePromptOpen, setSavePromptOpen] = useState(false);
  const [reminderViewOpen, setReminderViewOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Tracks notes created in this editing pass: hide Box/Alerts/Reminder toggles until re-opened later
  const [freshDraftIds, setFreshDraftIds] = useState<Set<string>>(() => new Set());
  const firstPromptShownRef = useRef(false);

  const [draftNum, setDraftNum] = useState('');
  const [draftMemo, setDraftMemo] = useState('');
  const [draftBox, setDraftBox] = useState(true);
  const [draftAlert, setDraftAlert] = useState(true);
  const loadedNoteIdRef = useRef<string | null>(null);
  const numInputRef = useRef<HTMLInputElement>(null);

  const nextDraw = useMemo(
    () => getNextDrawInfo('west', [], false, isZh, specialDraws),
    [isZh, specialDraws]
  );

  const urlNoteId = searchParams.get('id');
  useEffect(() => {
    if (urlNoteId && notes.some((n) => n.id === urlNoteId)) {
      setSelectedId(urlNoteId);
      setMobileView('detail');
      setReminderViewOpen(false);
    }
  }, [urlNoteId, notes]);

  // Pre-select newest note for desktop split pane without leaving mobile list view
  useEffect(() => {
    if (loaded && isDesktopLg && !selectedId && notes.length > 0) {
      setSelectedId(notes[0].id);
    }
  }, [loaded, isDesktopLg, selectedId, notes]);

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
      setDraftBox(true);
      setDraftAlert(true);
      setReminderViewOpen(false);
      return;
    }
    if (loadedNoteIdRef.current !== activeNote.id) {
      loadedNoteIdRef.current = activeNote.id;
      setDraftNum(activeNote.num);
      setDraftMemo(activeNote.note);
      setDraftBox(activeNote.boxEnabled);
      setDraftAlert(activeNote.alertEnabled !== false);
      setConfirmDeleteId(null);
      setReminderViewOpen(false);
    }
  }, [activeNote]);

  // Acknowledge live matches ONLY when the detail view for that note is actually visible
  useEffect(() => {
    if (activeNote && isDetailVisible) {
      acknowledgeMatchesForNote(activeNote.id);
    }
  }, [activeNote, isDetailVisible, acknowledgeMatchesForNote]);

  const clearFreshMark = (id: string) => {
    setFreshDraftIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const cleanupOrCommitLeavingNote = () => {
    if (!activeNote || loadedNoteIdRef.current !== activeNote.id) return;
    const isFresh = freshDraftIds.has(activeNote.id);
    const hasContent = draftNum.length > 0 || draftMemo.trim().length > 0;
    if (isFresh && !hasContent) {
      clearFreshMark(activeNote.id);
      deleteNote(activeNote.id);
      return;
    }
    clearFreshMark(activeNote.id);
  };

  const isFreshCreation = Boolean(activeNote && freshDraftIds.has(activeNote.id));
  const hasAnyContent = draftNum.length > 0 || draftMemo.trim().length > 0;
  const isDirty = Boolean(
    activeNote &&
      hasAnyContent &&
      (isFreshCreation ||
        draftNum !== activeNote.num ||
        draftMemo.trim() !== activeNote.note ||
        draftBox !== activeNote.boxEnabled ||
        draftAlert !== (activeNote.alertEnabled !== false))
  );

  const handleSelectNote = (id: string) => {
    cleanupOrCommitLeavingNote();
    clearFreshMark(id);
    setReminderViewOpen(false);
    setSelectedId(id);
    setMobileView('detail');
    setSearchParams({ id }, { replace: true });
  };

  const handleCreateNote = () => {
    cleanupOrCommitLeavingNote();
    setReminderViewOpen(false);
    const id = createNote({ num: '', note: '' });
    setFreshDraftIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    setSelectedId(id);
    setMobileView('detail');
    setSearchParams({ id }, { replace: true });
    window.setTimeout(() => numInputRef.current?.focus(), 40);
  };

  const maybePromptFirstBackup = () => {
    const validCount = notes.filter((n) => n.num.length > 0 || n.note.trim().length > 0).length;
    if (
      validCount >= 1 &&
      notes.length === 1 &&
      !meta.backupAcked &&
      !meta.vault &&
      !meta.google &&
      !firstPromptShownRef.current
    ) {
      firstPromptShownRef.current = true;
      setBackupModal({ open: true, mode: 'prompt' });
    }
  };

  const returnToNotesMenu = (msg?: string) => {
    setReminderViewOpen(false);
    setSavePromptOpen(false);
    setMobileView('list');
    if (!isDesktopLg) {
      setSelectedId(null);
    }
    setSearchParams({}, { replace: true });
    if (msg) {
      setToastMsg(msg);
      window.setTimeout(() => setToastMsg(null), 5000);
    }
    maybePromptFirstBackup();
  };

  const handleExplicitSave = () => {
    if (!activeNote || !isDirty) return;
    updateNote(activeNote.id, {
      num: draftNum,
      note: draftMemo,
      boxEnabled: draftBox,
      alertEnabled: draftAlert
    });
    clearFreshMark(activeNote.id);
    setSavePromptOpen(true);
  };

  const handleBackToList = () => {
    cleanupOrCommitLeavingNote();
    setReminderViewOpen(false);
    setMobileView('list');
    setSearchParams({}, { replace: true });
  };

  const handleDeleteNote = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    clearFreshMark(id);
    deleteNote(id);
    setConfirmDeleteId(null);
    setReminderViewOpen(false);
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

  const handleSaveReminder = (reminder: NoteReminder | undefined) => {
    if (!activeNote) return;
    updateNote(activeNote.id, { reminder });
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

  return (
    <div className="mx-auto flex min-h-[calc(100vh-140px)] max-w-7xl flex-col px-3 pt-4 pb-6 sm:px-6 sm:pt-6">
      <div className="flex-1 space-y-4 sm:space-y-5">
        {/* Header Card: Clean Title Left + New Note Top-Right Only */}
        <section className="rounded-2xl border border-[#E5DFD2] bg-white p-3.5 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <NotebookPen className="h-5 w-5 shrink-0 text-[#C89B3C]" />
              <h1 className="truncate text-[18px] font-extrabold tracking-tight text-[#111827] sm:text-2xl">
                {t('My 4D Notes', '心水笔记')}
              </h1>
              {notes.length > 0 && (
                <span className="inline-flex shrink-0 items-center rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 py-0.5 text-xs font-semibold text-[#4B5563]">
                  {notes.length} {t('notes', '条')}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleCreateNote}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#0F1218] px-3.5 text-xs font-bold whitespace-nowrap text-[#F0CB75] transition hover:bg-[#1E2433] sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{t('New Note', '记新号码')}</span>
            </button>
          </div>

          {toastMsg && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#C89B3C]/45 bg-[#FBF5E6] px-3 py-2 text-xs font-semibold text-[#4A3C22] sm:text-sm">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#9A7020]" />
                <span>{toastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setToastMsg(null)}
                className="rounded-lg p-1 text-[#6B7280] hover:text-[#111827]"
                aria-label={t('Dismiss', '关闭')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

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
        </section>

        {/* Main Content */}
        {!loaded ? (
          <div className="h-44 animate-pulse rounded-2xl border border-[#E5DFD2] bg-white/80" />
        ) : notes.length === 0 ? (
          <section className="rounded-2xl border border-[#E5DFD2] bg-white px-4 py-12 text-center shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)]">
            <NotebookPen className="mx-auto mb-3 h-10 w-10 text-[#C89B3C]" />
            <h2 className="text-base font-extrabold text-[#111827] sm:text-lg">
              {t('Write down lucky numbers in 5 seconds', '5 秒记下你的心水号码')}
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#4B5563] sm:text-sm">
              {t(
                'Jot down a car plate, birthday, or special number — no sign-in needed. 4D Dictionary and 42-year history load automatically.',
                '无需登录，随时记下车牌、生日或灵感号码；输入 4 位数即自动关联万字图解与 42 年开彩战绩。'
              )}
            </p>
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={handleCreateNote}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F1218] px-5 text-sm font-bold text-[#F0CB75] transition hover:bg-[#1E2433]"
              >
                <Plus className="h-4 w-4" />
                <span>{t('Write First Note', '记下第一条号码')}</span>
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-num text-base font-extrabold tracking-wider text-[#0F1218]">
                              {item.num || '----'}
                            </span>
                            {item.boxEnabled && (
                              <span className="rounded-md bg-[#F1EDE4] px-1.5 py-0.5 text-xs font-bold text-[#9A7020]">
                                {t('Box', '包字')}
                              </span>
                            )}
                            {item.reminder?.enabled && (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FBF5E6] px-1.5 py-0.5 text-xs font-bold text-[#9A7020]">
                                <BellRing className="h-3 w-3" />
                                <span className="font-mono-num">{item.reminder.remindTime}</span>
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

            {/* Note Detail OR Reminder Setup Screen */}
            <section
              className={`space-y-4 lg:block ${
                mobileView === 'list' ? 'hidden lg:block' : 'block'
              }`}
            >
              {!activeNote ? (
                <div className="hidden rounded-2xl border border-[#E5DFD2] bg-white px-6 py-16 text-center text-sm font-medium text-[#6B7280] lg:block">
                  {t('Select a note from the list or tap New Note.', '从左侧选择一条笔记，或点击「记新号码」。')}
                </div>
              ) : reminderViewOpen ? (
                <DrawReminderView
                  note={activeNote}
                  onSaveReminder={handleSaveReminder}
                  onDone={(msg) => returnToNotesMenu(msg)}
                  onCancel={() => returnToNotesMenu()}
                />
              ) : (
                <div className="space-y-4 rounded-2xl border border-[#E5DFD2] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(17,24,39,0.06)] sm:p-5">
                  {/* Mobile Back */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleBackToList}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-2.5 text-xs font-bold text-[#374151] lg:hidden"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>{t('All Notes', '全部笔记')}</span>
                    </button>
                    {isDirty && (
                      <span className="ml-auto text-xs font-semibold text-[#9A7020]">
                        {t('Unsaved changes', '有未保存的修改')}
                      </span>
                    )}
                  </div>

                  {/* Minimalist 2-Field Editor */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[190px_minmax(0,1fr)]">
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
                        onChange={(e) => setDraftNum(normalizeNoteNum(e.target.value))}
                        placeholder={t('Enter 4 digits', '请输入4位数')}
                        className="font-mono-num h-12 w-full rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 text-2xl font-extrabold tracking-[0.18em] text-[#0F1218] placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:tracking-normal placeholder:text-[#9CA3AF] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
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
                        onChange={(e) => setDraftMemo(e.target.value)}
                        placeholder={t(
                          'e.g. Car plate / Birthday / Special sign',
                          '例如：车牌号码 / 生日 / 特别见闻'
                        )}
                        className="w-full resize-y rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm leading-relaxed text-[#111827] placeholder:text-[#6B7280] focus:border-[#C89B3C] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Action Row: Single-row Box/Alerts/Reminder when re-opened + Dirty-gated Save + Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#F1EDE4] py-2.5">
                    {!isFreshCreation ? (
                      <div className="no-scrollbar flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto">
                        {/* Box */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={draftBox}
                          onClick={() => setDraftBox((v) => !v)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition ${
                            draftBox
                              ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                              : 'border-[#E5DFD2] bg-white text-[#6B7280]'
                          }`}
                        >
                          <span>{t('Box', '包字')}</span>
                          <span
                            className={`inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                              draftBox ? 'bg-[#C89B3C]' : 'bg-gray-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-2.5 w-2.5 rounded-full bg-white shadow transition-transform ${
                                draftBox ? 'translate-x-3' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                        </button>

                        {/* Alerts */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={draftAlert}
                          onClick={() => setDraftAlert((v) => !v)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition ${
                            draftAlert
                              ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                              : 'border-[#E5DFD2] bg-white text-[#6B7280]'
                          }`}
                        >
                          {draftAlert ? (
                            <Bell className="h-3.5 w-3.5 text-[#9A7020]" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" />
                          )}
                          <span>{t('Alerts', '提醒')}</span>
                        </button>

                        {/* Scheduled Notification Reminder */}
                        <button
                          type="button"
                          onClick={() => setReminderViewOpen(true)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition ${
                            activeNote.reminder?.enabled
                              ? 'border-[#C89B3C] bg-[#FBF5E6] text-[#4A3C22]'
                              : 'border-[#E5DFD2] bg-white text-[#374151] hover:border-[#C89B3C]'
                          }`}
                        >
                          <BellRing className="h-3.5 w-3.5 text-[#9A7020]" />
                          <span>
                            {activeNote.reminder?.enabled
                              ? activeNote.reminder.remindTime
                              : t('Reminder', '定时')}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <div />
                    )}

                    {/* Save (disabled when unchanged) + Delete */}
                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!isDirty}
                        onClick={handleExplicitSave}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#C89B3C] px-3 text-xs font-bold text-white transition hover:bg-[#B38629] disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-400"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{t('Save', '保存')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteNote(activeNote.id)}
                        className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition ${
                          confirmDeleteId === activeNote.id
                            ? 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                            : 'border-[#E5DFD2] bg-white text-[#6B7280] hover:border-red-200 hover:text-red-700'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>
                          {confirmDeleteId === activeNote.id
                            ? t('Confirm?', '确认？')
                            : t('Delete', '删除')}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Instant 4D Dictionary (top) + 42-Year History & Operator Table + Draw Dates (bottom) */}
                  <NoteNumberInsights num={draftNum} />
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Stuck to the very bottom: Subtle "Forgot Password"-style link */}
      <footer className="mt-auto pt-16 pb-2 text-center text-xs text-[#6B7280]">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span>
            {t('Switched phones or lost notes?', '换了新手机或想找回旧笔记？')}{' '}
            <button
              type="button"
              onClick={() => setBackupModal({ open: true, mode: 'restore' })}
              className="font-semibold text-[#9A7020] underline underline-offset-2 hover:text-[#4A3C22]"
            >
              {t('Restore from Recovery QR Code', '点击上传恢复二维码找回')}
            </button>
          </span>

          {notes.length >= 1 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() =>
                  setBackupModal({
                    open: true,
                    mode: meta.backupAcked ? 'guide' : 'prompt'
                  })
                }
                className="font-semibold text-[#6B7280] underline underline-offset-2 hover:text-[#111827]"
              >
                {syncError
                  ? t('Sync pending — retry backup', '云端待重连 · 查看备份')
                  : meta.backupAcked
                    ? t('View backup QR Code / Google sync', '查看恢复二维码 / 云端同步')
                    : t('Back up notes to prevent loss', '设置笔记防丢备份')}
              </button>
            </>
          )}
        </div>
      </footer>

      {/* Post-Save Confirmation Dialog: "Set notification reminder for next draw?" */}
      {savePromptOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                returnToNotesMenu(t('Note saved.', '笔记已保存。'));
              }
            }}
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#E5DFD2] bg-white p-5 shadow-2xl">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FBF5E6] text-[#9A7020]">
                  <Check className="h-5 w-5" />
                </span>
                <h2 className="text-base font-extrabold text-[#111827]">
                  {t('Note Saved!', '笔记已保存！')}
                </h2>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#374151] sm:text-sm">
                {t(
                  `Would you like us to send a phone notification reminder before the next draw (${formatDrawDate(nextDraw.isoDate, false)})?`,
                  `是否要在下一个开彩日（${formatDrawDate(nextDraw.isoDate, true)}）发通知提醒您查看这组号码？`
                )}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    returnToNotesMenu(t('Note saved.', '笔记已保存。'))
                  }
                  className="h-10 rounded-xl border border-[#E5DFD2] bg-[#FAF8F4] text-xs font-bold text-[#374151] transition hover:bg-[#F1EDE4] sm:text-sm"
                >
                  {t('No, Back to Notes', '不用，返回笔记')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSavePromptOpen(false);
                    setReminderViewOpen(true);
                  }}
                  className="h-10 rounded-xl bg-[#0F1218] text-xs font-bold text-[#F0CB75] transition hover:bg-[#1E2433] sm:text-sm"
                >
                  {t('Yes, Set Time', '要，设置时间')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <NotebookBackupModal
        open={backupModal.open}
        initialMode={backupModal.mode}
        onClose={() => setBackupModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};

export default NotesPage;
