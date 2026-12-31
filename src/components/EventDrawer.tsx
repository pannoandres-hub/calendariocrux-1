import { useEffect, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  Copy,
  Download,
  Mail,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  DEFAULT_REMINDERS,
  formatReminderLabel,
  getEventTypeInfo,
  MONTHS_ES,
  ROLE_META,
  STATUS_META,
  type CalendarEvent,
  type CalendarWorkspace,
  type ChecklistItem,
  type DateType,
  type EventComment,
  type EventStatus,
  type UserRole,
} from '../types/calendar';
import {
  buildGoogleCalendarUrl,
  buildReminderMailtoUrl,
  downloadEventIcs,
} from '../lib/exportUtils';
import {
  computeUpcomingReminders,
  scheduleReminderEmails,
  sendInstantReminderEmail,
} from '../lib/emailApi';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { safeId, sanitizeReminders } from '../lib/validation';

interface EventDrawerProps {
  calendar: CalendarWorkspace;
  event: CalendarEvent | null;
  isNew: boolean;
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    eventId: string | null,
    data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
  ) => Promise<void>;
  onDuplicate: (ev: CalendarEvent) => Promise<void>;
  onDelete: (ev: CalendarEvent) => Promise<void>;
  userRole: UserRole;
  isLiveFirestore: boolean;
  currentUserId: string | null;
  currentUserName: string;
  currentUserEmail: string;
  canEditFull: boolean;
  canEditContributor: boolean;
  canEditSharedReminders: boolean;
  canComment: boolean;
  canDelete: boolean;
  onToast?: (msg: string) => void;
}

function areReminderArraysEqual(a: number[], b: number[]): boolean {
  const sa = sanitizeReminders(a);
  const sb = sanitizeReminders(b);
  if (sa.length !== sb.length) return false;
  return sa.every((val, idx) => val === sb[idx]);
}

function formatCommentTime(raw: EventComment['createdAt']): string {
  if (!raw) return 'Ahora';
  let date: Date;
  if (raw instanceof Date) {
    date = raw;
  } else if (typeof raw === 'string') {
    date = new Date(raw);
  } else if (typeof raw === 'object' && 'seconds' in raw) {
    date = new Date(raw.seconds * 1000);
  } else {
    return '';
  }
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EventDrawer({
  calendar,
  event,
  isNew,
  isOpen,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
  userRole,
  isLiveFirestore,
  currentUserId,
  currentUserName,
  currentUserEmail,
  canEditFull,
  canEditContributor,
  canEditSharedReminders,
  canComment,
  canDelete,
  onToast,
}: EventDrawerProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState(0);
  const [dateType, setDateType] = useState<DateType>('week');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateLabel, setDateLabel] = useState('A definir');
  const [status, setStatus] = useState<EventStatus>('pendiente');
  const [presenter, setPresenter] = useState('');
  const [mandatorySectors, setMandatorySectors] = useState<string[]>([]);
  const [openToAllNote, setOpenToAllNote] = useState(true);
  const [location, setLocation] = useState('A definir');
  const [duration, setDuration] = useState('');
  const [objectives, setObjectives] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [comments, setComments] = useState<EventComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Email reminders state (shared event defaults + per-user overrides)
  const [reminders, setReminders] = useState<number[]>(DEFAULT_REMINDERS);
  const [sharedReminders, setSharedReminders] = useState<number[]>(DEFAULT_REMINDERS);
  const [initialEffectiveReminders, setInitialEffectiveReminders] = useState<number[]>(DEFAULT_REMINDERS);
  const [hasPersonalOverride, setHasPersonalOverride] = useState(false);
  const [loadingReminderPref, setLoadingReminderPref] = useState(false);
  const [customReminderDays, setCustomReminderDays] = useState('');
  const [savingReminders, setSavingReminders] = useState(false);
  const [sendingEmailNow, setSendingEmailNow] = useState(false);
  const [schedulingEmail, setSchedulingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<string>('');
  const [showScopePrompt, setShowScopePrompt] = useState(false);
  const [pendingSaveMode, setPendingSaveMode] = useState<'full' | 'reminders-only' | 'schedule-email'>('full');

  const canEditFields = canEditFull;
  const canEditOperational = canEditFull || canEditContributor;

  const eventTypes = calendar.eventTypes || [];
  const sectorList = calendar.sectors || [];
  const responsibleList = calendar.responsibles || [];

  useEffect(() => {
    if (!isOpen || !event) return;
    setTitle(event.title);
    setCategory(event.category || eventTypes[0]?.id || 'general');
    setMonth(event.month);
    setDateType(event.dateType);
    setStartDate(event.startDate);
    setEndDate(event.endDate);
    setDateLabel(event.dateLabel);
    setStatus(event.status);
    setPresenter(event.presenter);
    setMandatorySectors(event.mandatorySectors || []);
    setOpenToAllNote(event.openToAllNote ?? true);
    setLocation(event.location || 'A definir');
    setDuration(event.duration || '');
    setObjectives(event.objectives || '');
    setDescription(event.description || '');
    setAssignedTo(event.assignedTo || responsibleList[0] || '');
    setChecklist(event.checklist || []);
    setNewTaskText('');
    setNewTaskAssignee('');
    setConfirmDelete(false);
    setErrorMsg('');
    setCommentText('');
    setShowScopePrompt(false);
    setCustomReminderDays('');
    setEmailFeedback('');
    const baseShared = sanitizeReminders(event.reminders);
    setSharedReminders(baseShared);
    setReminders(baseShared);
    setInitialEffectiveReminders(baseShared);
    setHasPersonalOverride(false);
  }, [isOpen, event, eventTypes, responsibleList]);

  // Load personal reminder override doc (if signed in & existing event)
  useEffect(() => {
    if (!isOpen || !event || isNew || !isLiveFirestore || !currentUserId) {
      setHasPersonalOverride(false);
      setLoadingReminderPref(false);
      return;
    }
    let cancelled = false;
    const prefPath = `calendars/${calendar.id}/events/${event.id}/reminderPrefs/${currentUserId}`;
    const loadPref = async () => {
      setLoadingReminderPref(true);
      try {
        const snap = await getDoc(doc(db, prefPath));
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as { daysBefore?: number[] };
          const personal = sanitizeReminders(
            Array.isArray(data.daysBefore) ? data.daysBefore : DEFAULT_REMINDERS
          );
          setHasPersonalOverride(true);
          setReminders(personal);
          setInitialEffectiveReminders(personal);
        } else {
          const baseShared = sanitizeReminders(event.reminders);
          setHasPersonalOverride(false);
          setReminders(baseShared);
          setInitialEffectiveReminders(baseShared);
        }
      } catch (err) {
        console.warn('No se pudieron cargar recordatorios personales:', err);
      } finally {
        if (!cancelled) setLoadingReminderPref(false);
      }
    };
    loadPref();
    return () => {
      cancelled = true;
    };
  }, [isOpen, calendar.id, event?.id, event?.reminders, isNew, isLiveFirestore, currentUserId]);

  useEffect(() => {
    if (!isOpen || !event || isNew || !isLiveFirestore) {
      setComments([]);
      return;
    }
    const path = `calendars/${calendar.id}/events/${event.id}/comments`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EventComment, 'id'>),
          }))
        );
      },
      (err) => {
        console.warn('No se pudieron cargar comentarios:', err.message);
      }
    );
    return unsubscribe;
  }, [isOpen, calendar.id, event?.id, isNew, isLiveFirestore]);

  if (!isOpen || !event) return null;

  const typeInfo = getEventTypeInfo(eventTypes, category);
  const doneCount = checklist.filter((c) => c.done).length;
  const progressPct = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : 0;

  const toggleSector = (sector: string) => {
    if (!canEditFields) return;
    setMandatorySectors((prev) =>
      prev.includes(sector) ? prev.filter((s) => s !== sector) : [...prev, sector]
    );
  };

  const handleAddTask = () => {
    const clean = newTaskText.trim();
    if (!clean || !canEditOperational || checklist.length >= 30) return;
    setChecklist((prev) => [
      ...prev,
      {
        id: safeId('ck'),
        text: clean.slice(0, 240),
        done: false,
        assignee: newTaskAssignee.trim().slice(0, 80) || assignedTo || 'General',
      },
    ]);
    setNewTaskText('');
    setNewTaskAssignee('');
  };

  const handleToggleTask = (id: string) => {
    if (!canEditOperational) return;
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const handleDeleteTask = (id: string) => {
    if (!canEditOperational) return;
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const remindersDirty = !areReminderArraysEqual(reminders, initialEffectiveReminders);

  const toggleReminderDay = (days: number) => {
    setReminders((prev) => {
      if (prev.includes(days)) {
        return prev.filter((d) => d !== days);
      }
      return sanitizeReminders([...prev, days]);
    });
  };

  const handleAddCustomReminder = () => {
    const raw = customReminderDays.trim();
    if (!raw) return;
    const num = Math.round(Number(raw));
    if (!Number.isFinite(num) || num < 0 || num > 365) {
      setErrorMsg('Ingresá una cantidad de días válida (0 a 365).');
      return;
    }
    if (reminders.length >= 15 && !reminders.includes(num)) {
      setErrorMsg('Podés configurar hasta 15 recordatorios por evento.');
      return;
    }
    setErrorMsg('');
    setReminders((prev) => sanitizeReminders([...prev, num]));
    setCustomReminderDays('');
  };

  const savePersonalOverride = async (days: number[]) => {
    if (!currentUserId || !currentUserEmail || isNew) return;
    const clean = sanitizeReminders(days);
    const prefPath = `calendars/${calendar.id}/events/${event.id}/reminderPrefs/${currentUserId}`;
    try {
      await setDoc(doc(db, prefPath), {
        daysBefore: clean,
        email: currentUserEmail.toLowerCase().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      setHasPersonalOverride(true);
      setReminders(clean);
      setInitialEffectiveReminders(clean);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, prefPath);
    }
  };

  const clearPersonalOverride = async () => {
    if (!currentUserId || isNew) return;
    const prefPath = `calendars/${calendar.id}/events/${event.id}/reminderPrefs/${currentUserId}`;
    try {
      await deleteDoc(doc(db, prefPath));
      setHasPersonalOverride(false);
    } catch (err) {
      console.warn('No se pudo limpiar la preferencia personal:', err);
    }
  };

  const handleResetToSharedReminders = async () => {
    if (!currentUserId || isNew) return;
    setSavingReminders(true);
    try {
      await clearPersonalOverride();
      setReminders(sharedReminders);
      setInitialEffectiveReminders(sharedReminders);
      onToast?.('Volviste a los recordatorios compartidos del evento.');
    } finally {
      setSavingReminders(false);
    }
  };

  const saveSharedRemindersDoc = async (days: number[]) => {
    const clean = sanitizeReminders(days);
    const evPath = `calendars/${calendar.id}/events/${event.id}`;
    try {
      await updateDoc(doc(db, evPath), {
        reminders: clean,
        updatedAt: serverTimestamp(),
      });
      setSharedReminders(clean);
      setReminders(clean);
      setInitialEffectiveReminders(clean);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, evPath);
    }
  };

  const commitEventSave = async (remindersToPersistOnEvent: number[]) => {
    setSaving(true);
    setErrorMsg('');
    try {
      await onSave(isNew ? null : event.id, {
        title,
        category: category || eventTypes[0]?.id || 'general',
        month,
        dateType,
        startDate,
        endDate,
        dateLabel,
        status,
        presenter,
        mandatorySectors,
        openToAllNote,
        location,
        duration,
        objectives,
        description,
        assignedTo,
        checklist,
        reminders: sanitizeReminders(remindersToPersistOnEvent),
        order: event.order ?? 0,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!canEditOperational) return;
    if (!title.trim()) {
      setErrorMsg('El título del evento es obligatorio.');
      return;
    }

    if (!isNew && remindersDirty && currentUserId && currentUserEmail) {
      if (canEditSharedReminders) {
        setPendingSaveMode('full');
        setShowScopePrompt(true);
        return;
      }
      await savePersonalOverride(reminders);
      await commitEventSave(sharedReminders);
      onToast?.('Recordatorios guardados solo para vos.');
      return;
    }

    await commitEventSave(isNew ? reminders : sharedReminders);
  };

  const handleQuickSaveReminders = async () => {
    if (isNew || !currentUserId || !currentUserEmail) return;
    if (canEditSharedReminders) {
      setPendingSaveMode('reminders-only');
      setShowScopePrompt(true);
      return;
    }
    setSavingReminders(true);
    setErrorMsg('');
    try {
      await savePersonalOverride(reminders);
      onToast?.('Recordatorios guardados solo para vos.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron guardar los recordatorios.'
      );
    } finally {
      setSavingReminders(false);
    }
  };

  const handleConfirmReminderScope = async (scope: 'self' | 'all') => {
    setShowScopePrompt(false);
    const clean = sanitizeReminders(reminders);
    setSavingReminders(true);
    setErrorMsg('');
    try {
      if (scope === 'self') {
        if (pendingSaveMode === 'schedule-email') {
          await executeScheduleEventEmails('self', clean);
        } else {
          await savePersonalOverride(clean);
          if (pendingSaveMode === 'full') {
            await commitEventSave(sharedReminders);
          }
          onToast?.('Recordatorios actualizados solo para vos.');
        }
      } else {
        if (pendingSaveMode === 'schedule-email') {
          await executeScheduleEventEmails('all', clean);
        } else {
          if (hasPersonalOverride) {
            await clearPersonalOverride();
          }
          if (pendingSaveMode === 'full') {
            if (canEditFull) {
              setSharedReminders(clean);
              setInitialEffectiveReminders(clean);
              await commitEventSave(clean);
            } else {
              await saveSharedRemindersDoc(clean);
              await commitEventSave(clean);
            }
          } else {
            await saveSharedRemindersDoc(clean);
          }
          onToast?.('Recordatorios actualizados para todos los del calendario.');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron actualizar los recordatorios.'
      );
    } finally {
      setSavingReminders(false);
    }
  };

  const executeScheduleEventEmails = async (
    scope: 'self' | 'all',
    activeDays: number[]
  ) => {
    setSchedulingEmail(true);
    setEmailFeedback('');
    try {
      const eventSnapshot: CalendarEvent = {
        ...event,
        title,
        category,
        month,
        dateType,
        startDate,
        endDate,
        dateLabel,
        status,
        presenter,
        mandatorySectors,
        openToAllNote,
        location,
        duration,
        objectives,
        description,
        assignedTo,
        checklist,
        reminders: activeDays,
      };
      const upcoming = computeUpcomingReminders([eventSnapshot]);
      if (upcoming.length === 0) {
        setEmailFeedback(
          'No hay alertas dentro de los próximos 30 días para programar (Resend admite hasta 30 días de anticipación).'
        );
        return;
      }
      const res = await scheduleReminderEmails({
        calendarId: calendar.id,
        calendarName: calendar.name,
        scope,
        items: upcoming.map((u) => ({
          event: u.event,
          daysBefore: u.daysBefore,
        })),
        eventTypes,
      });
      const msg =
        res.scheduled > 0
          ? `${res.scheduled} ${res.scheduled === 1 ? 'correo programado' : 'correos programados'} en Resend${scope === 'all' ? ` (${res.recipientsCount} destinatarios)` : ' solo para vos'}.`
          : 'No se programó ningún correo porque las fechas ya pasaron o superan los 30 días.';
      setEmailFeedback(msg);
      onToast?.(msg);
    } catch (err) {
      setEmailFeedback(
        err instanceof Error ? err.message : 'No se pudieron programar los correos.'
      );
    } finally {
      setSchedulingEmail(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (isNew || !currentUserId) return;
    setSendingEmailNow(true);
    setEmailFeedback('');
    try {
      const eventSnapshot: CalendarEvent = {
        ...event,
        title,
        category,
        month,
        dateType,
        startDate,
        endDate,
        dateLabel,
        status,
        presenter,
        mandatorySectors,
        openToAllNote,
        location,
        duration,
        objectives,
        description,
        assignedTo,
        checklist,
        reminders,
      };
      await sendInstantReminderEmail({
        calendarId: calendar.id,
        calendarName: calendar.name,
        scope: 'self',
        event: eventSnapshot,
        eventTypes,
      });
      const msg = `Correo de prueba enviado a ${currentUserEmail}.`;
      setEmailFeedback(msg);
      onToast?.(msg);
    } catch (err) {
      setEmailFeedback(
        err instanceof Error ? err.message : 'No se pudo enviar el correo de prueba.'
      );
    } finally {
      setSendingEmailNow(false);
    }
  };

  const handleTriggerScheduleEmails = async () => {
    if (isNew || !currentUserId) return;
    if (canEditSharedReminders) {
      setPendingSaveMode('schedule-email');
      setShowScopePrompt(true);
      return;
    }
    await executeScheduleEventEmails('self', sanitizeReminders(reminders));
  };

  const handleSendComment = async () => {
    const clean = commentText.trim();
    if (!clean || !canComment || isNew || !currentUserId) return;
    setSendingComment(true);
    const path = `calendars/${calendar.id}/events/${event.id}/comments`;
    try {
      await addDoc(collection(db, path), {
        text: clean.slice(0, 1500),
        authorId: currentUserId,
        authorName: currentUserName.slice(0, 120) || 'Miembro',
        authorRole: userRole,
        createdAt: serverTimestamp(),
      });
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (comment: EventComment) => {
    const path = `calendars/${calendar.id}/events/${event.id}/comments/${comment.id}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const previewEvent: CalendarEvent = {
    ...event,
    title,
    category,
    month,
    dateType,
    startDate,
    endDate,
    dateLabel,
    status,
    presenter,
    mandatorySectors,
    openToAllNote,
    location,
    duration,
    objectives,
    description,
    assignedTo,
    checklist,
    reminders,
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside className="relative w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`text-xs font-medium px-2.5 py-1 rounded-md border whitespace-nowrap ${typeInfo.style.bg} ${typeInfo.style.text} ${typeInfo.style.border}`}
            >
              {typeInfo.name}
            </span>
            {!canEditOperational && (
              <span className="text-xs text-slate-400">Solo lectura</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!isNew && (
              <>
                <a
                  href={buildGoogleCalendarUrl(previewEvent, eventTypes, calendar.year)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abrir en Google Calendar"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Google Cal</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    downloadEventIcs(
                      previewEvent,
                      eventTypes,
                      calendar.name,
                      calendar.year,
                      reminders
                    )
                  }
                  title="Descargar .ics con recordatorios"
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" />
                </button>
              </>
            )}
            {!isNew && canEditFull && (
              <button
                type="button"
                onClick={async () => {
                  await onDuplicate(previewEvent);
                  onClose();
                }}
                title="Duplicar evento"
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel"
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scroll px-5 sm:px-7 py-6 space-y-6">
          {errorMsg && (
            <div className="p-3 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            {canEditFields ? (
              <textarea
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                rows={2}
                maxLength={180}
                placeholder="Título del evento..."
                className="w-full text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight resize-none border border-transparent hover:border-slate-200 focus:border-indigo-400 rounded-lg px-2 py-1 -mx-2 bg-transparent transition-colors"
              />
            ) : (
              <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight leading-snug">
                {title}
              </h2>
            )}
          </div>

          <div className="border-t border-b border-slate-200/80 py-4 space-y-3 text-sm">
            {/* Tipo de evento dinámico */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Tipo de evento</span>
              {canEditFields ? (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 focus:border-indigo-500"
                >
                  {eventTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-slate-800">{typeInfo.name}</span>
              )}
            </div>

            {/* Estado */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Estado</span>
              {canEditOperational ? (
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                >
                  {(Object.keys(STATUS_META) as EventStatus[]).map((key) => (
                    <option key={key} value={key}>
                      {STATUS_META[key].label}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-slate-800">{STATUS_META[status].label}</span>
              )}
            </div>

            {/* Mes y modalidad */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Mes y modalidad</span>
              {canEditFields ? (
                <div className="flex flex-wrap gap-2">
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                  >
                    {MONTHS_ES.map((m, idx) => (
                      <option key={m} value={idx}>
                        {m} {calendar.year}
                      </option>
                    ))}
                  </select>
                  <select
                    value={dateType}
                    onChange={(e) => setDateType(e.target.value as DateType)}
                    className="text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                  >
                    <option value="exact">Fecha exacta</option>
                    <option value="range">Rango de fechas</option>
                    <option value="week">Semana estimativa</option>
                    <option value="tbd">A definir</option>
                  </select>
                </div>
              ) : (
                <span className="text-slate-800">
                  {MONTHS_ES[month]} {calendar.year}
                </span>
              )}
            </div>

            {/* Fechas */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Fecha</span>
              {canEditFields ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={dateLabel}
                    onChange={(e) => setDateLabel(e.target.value)}
                    maxLength={120}
                    placeholder="Ej: 3.ª semana / A definir"
                    className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">Inicio</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                          setStartDate(e.target.value);
                          if (e.target.value.startsWith(`${calendar.year}-`)) {
                            setMonth(Number(e.target.value.slice(5, 7)) - 1);
                          }
                        }}
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">Fin (opcional)</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <span className="text-slate-800 tabular-nums">{dateLabel}</span>
              )}
            </div>

            {/* Responsable */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Responsable</span>
              {canEditFields ? (
                <div className="flex gap-2">
                  <input
                    list="crux-responsibles-list"
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    maxLength={120}
                    placeholder="Elegí o escribí responsable"
                    className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                  />
                  <datalist id="crux-responsibles-list">
                    {responsibleList.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              ) : (
                <span className="text-slate-800">{assignedTo || '—'}</span>
              )}
            </div>

            {/* Dictado / Coordina */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Dicta / Coordina</span>
              {canEditFields ? (
                <input
                  type="text"
                  value={presenter}
                  onChange={(e) => setPresenter(e.target.value)}
                  maxLength={240}
                  placeholder="Interno o externo"
                  className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                />
              ) : (
                <span className="text-slate-800">{presenter || 'A definir'}</span>
              )}
            </div>

            {/* Lugar */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Lugar</span>
              {canEditOperational ? (
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={160}
                  placeholder="A definir"
                  className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                />
              ) : (
                <span className="text-slate-800">{location || 'A definir'}</span>
              )}
            </div>

            {/* Duración */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1 sm:gap-4 items-center">
              <span className="text-xs font-medium text-slate-500">Duración</span>
              {canEditFields ? (
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  maxLength={80}
                  placeholder="Ej: 45-60 min"
                  className="w-full text-sm border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                />
              ) : (
                <span className="text-slate-800">{duration || '—'}</span>
              )}
            </div>

            {/* Sectores */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-1.5 sm:gap-4 items-start pt-1">
              <span className="text-xs font-medium text-slate-500 pt-1">
                Sectores
              </span>
              <div className="space-y-2">
                {canEditFields ? (
                  <div className="flex flex-wrap gap-1.5">
                    {sectorList.map((sec) => {
                      const active = mandatorySectors.includes(sec);
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => toggleSector(sec)}
                          className={`text-xs px-2 py-1 rounded-md border transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sec}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-800">
                    {mandatorySectors.join(', ') || 'General'}
                  </p>
                )}

                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={openToAllNote}
                    disabled={!canEditFields}
                    onChange={(e) => setOpenToAllNote(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Abierto al resto de interesados
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Objetivos
              </label>
              {canEditOperational ? (
                <textarea
                  value={objectives}
                  onChange={(e) => setObjectives(e.target.value)}
                  rows={2}
                  maxLength={1200}
                  placeholder="¿Qué buscamos lograr?"
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-800 leading-relaxed"
                />
              ) : (
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {objectives || 'Sin objetivos.'}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Descripción y notas
              </label>
              {canEditOperational ? (
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={2400}
                  placeholder="Detalles, materiales, consignas..."
                  className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-800 leading-relaxed"
                />
              ) : (
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {description || 'Sin descripción adicional.'}
                </p>
              )}
            </div>
          </div>

          {/* Recordatorios por correo */}
          <div className="pt-4 border-t border-slate-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Recordatorios por correo
                </h3>
              </div>
              {hasPersonalOverride ? (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                    Personal (solo vos)
                  </span>
                  {!isNew && currentUserId && (
                    <button
                      type="button"
                      disabled={savingReminders}
                      onClick={handleResetToSharedReminders}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 transition-colors"
                      title="Volver a la configuración compartida"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Usar compartida
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Compartidos del evento
                </span>
              )}
            </div>

            {loadingReminderPref ? (
              <p className="text-xs text-slate-400">Cargando preferencias...</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_REMINDERS.map((days) => {
                    const active = reminders.includes(days);
                    const disabled = !isNew && !currentUserId;
                    return (
                      <button
                        key={days}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleReminderDay(days)}
                        className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                      >
                        {formatReminderLabel(days)}
                      </button>
                    );
                  })}

                  {reminders
                    .filter((d) => !DEFAULT_REMINDERS.includes(d))
                    .map((days) => (
                      <span
                        key={days}
                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border bg-indigo-50 text-indigo-800 border-indigo-200"
                      >
                        {formatReminderLabel(days)}
                        {(isNew || currentUserId) && (
                          <button
                            type="button"
                            onClick={() => toggleReminderDay(days)}
                            aria-label={`Quitar recordatorio de ${days} días`}
                            className="text-indigo-500 hover:text-indigo-900"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                </div>

                {(isNew || currentUserId) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={365}
                        value={customReminderDays}
                        onChange={(e) => setCustomReminderDays(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomReminder();
                          }
                        }}
                        placeholder="Ej: 45"
                        className="w-20 text-xs font-mono tabular-nums border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                      />
                      <span className="text-xs text-slate-500">días antes</span>
                      <button
                        type="button"
                        onClick={handleAddCustomReminder}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        Agregar
                      </button>
                    </div>

                    {!isNew && remindersDirty && (
                      <button
                        type="button"
                        disabled={savingReminders}
                        onClick={handleQuickSaveReminders}
                        className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        {savingReminders
                          ? 'Guardando...'
                          : canEditSharedReminders
                            ? 'Guardar recordatorios'
                            : 'Guardar solo para mí'}
                      </button>
                    )}
                  </div>
                )}

                {reminders.length === 0 && (
                  <p className="text-xs text-slate-400">
                    Sin recordatorios activos para este evento.
                  </p>
                )}

                <div className="space-y-2.5 pt-1">
                  {!isNew && currentUserId && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={sendingEmailNow || schedulingEmail}
                        onClick={handleSendTestEmail}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        {sendingEmailNow ? 'Enviando...' : 'Enviar mail de prueba'}
                      </button>
                      <button
                        type="button"
                        disabled={sendingEmailNow || schedulingEmail}
                        onClick={handleTriggerScheduleEmails}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-50 rounded-lg transition-colors"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        {schedulingEmail ? 'Programando...' : 'Programar avisos (30 d)'}
                      </button>
                    </div>
                  )}

                  {emailFeedback && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      {emailFeedback}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      Los envíos automáticos usan Resend (hasta 30 días antes). También se incluyen como alertas en el archivo .ics.
                    </span>
                    {!isNew && (
                      <div className="flex items-center gap-3 shrink-0">
                        <a
                          href={buildReminderMailtoUrl(
                            previewEvent,
                            currentUserEmail,
                            calendar.name,
                            reminders,
                            eventTypes
                          )}
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                          <Mail className="w-3 h-3" />
                          Redactar mail
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            downloadEventIcs(
                              previewEvent,
                              eventTypes,
                              calendar.name,
                              calendar.year,
                              reminders
                            )
                          }
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-medium"
                        >
                          <Download className="w-3 h-3" />
                          .ics con alertas
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Checklist */}
          <div className="pt-2 border-t border-slate-200/80">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Checklist de tareas
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {doneCount}/{checklist.length} ({progressPct}%)
              </span>
            </div>

            {checklist.length > 0 && (
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mb-3">
                <div
                  className="h-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              {checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 py-2 px-2.5 rounded-lg hover:bg-slate-50 group border border-transparent hover:border-slate-200/70 transition-colors"
                >
                  <button
                    type="button"
                    disabled={!canEditOperational}
                    onClick={() => handleToggleTask(item.id)}
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                      item.done
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-300 bg-white hover:border-indigo-400'
                    }`}
                  >
                    {item.done && <Check className="w-3 h-3" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm leading-snug ${
                        item.done ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {item.text}
                    </p>
                    {item.assignee && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {item.assignee}
                      </p>
                    )}
                  </div>
                  {canEditOperational && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(item.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 transition-all"
                      title="Quitar tarea"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canEditOperational && checklist.length < 30 && (
              <div className="mt-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTask();
                    }
                  }}
                  maxLength={240}
                  placeholder="Nueva tarea..."
                  className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
                />
                <input
                  type="text"
                  list="crux-responsibles-list"
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTask();
                    }
                  }}
                  maxLength={80}
                  placeholder="Responsable"
                  className="sm:w-36 text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddTask}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              </div>
            )}
          </div>

          {/* Comentarios */}
          {!isNew && (
            <div className="pt-4 border-t border-slate-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Comentarios
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {comments.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Sin comentarios todavía.
                  </p>
                ) : (
                  comments.map((cm) => {
                    const canDel =
                      canEditFull ||
                      (currentUserId && cm.authorId === currentUserId);
                    return (
                      <div
                        key={cm.id}
                        className="bg-slate-50 border border-slate-200/70 rounded-lg px-3.5 py-2.5 group"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-slate-800">
                              {cm.authorName}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-500">
                              {ROLE_META[cm.authorRole]?.label || cm.authorRole}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-400 font-mono text-[11px] tabular-nums">
                              {formatCommentTime(cm.createdAt)}
                            </span>
                          </div>
                          {canDel && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(cm)}
                              className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 transition-all"
                              title="Eliminar comentario"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                          {cm.text}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {canComment && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendComment();
                      }
                    }}
                    maxLength={1500}
                    placeholder="Escribí una nota o consulta..."
                    className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white"
                  />
                  <button
                    type="button"
                    disabled={sendingComment || !commentText.trim()}
                    onClick={handleSendComment}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 rounded-lg transition-colors shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Enviar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <div>
            {!isNew && canDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            )}
            {!isNew && canDelete && confirmDelete && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onDelete(event);
                    onClose();
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
            >
              {canEditOperational ? 'Cancelar' : 'Cerrar'}
            </button>
            {canEditOperational && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                {saving ? 'Guardando...' : isNew ? 'Crear evento' : 'Guardar cambios'}
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Confirmation prompt: personal vs shared reminder update */}
      {showScopePrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setShowScopePrompt(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900">
                  ¿Para vos o para todos?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {pendingSaveMode === 'schedule-email'
                    ? 'Elegí si querés programar los correos automáticos de los próximos 30 días solo a tu casilla o para todos los miembros del calendario.'
                    : 'Modificaste los recordatorios por correo de este evento. Elegí si querés aplicar el cambio solo a tu cuenta o para todos los usuarios que comparten este calendario.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScopePrompt(false)}
                aria-label="Cerrar pregunta"
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-medium text-slate-900">Nuevas alertas: </span>
              {reminders.length > 0
                ? reminders.map(formatReminderLabel).join(' · ')
                : 'Sin recordatorios'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={savingReminders || saving}
                onClick={() => handleConfirmReminderScope('self')}
                className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <User className="w-4 h-4 text-indigo-600" />
                  Solo para mí
                </span>
                <span className="text-[11px] text-slate-500 leading-snug">
                  No cambia las alertas de los demás miembros.
                </span>
              </button>

              <button
                type="button"
                disabled={savingReminders || saving}
                onClick={() => handleConfirmReminderScope('all')}
                className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl border border-indigo-600 bg-indigo-600 hover:bg-indigo-700 transition-colors text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Users className="w-4 h-4 text-indigo-100" />
                  Para todos
                </span>
                <span className="text-[11px] text-indigo-100 leading-snug">
                  Actualiza los recordatorios compartidos del evento.
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
