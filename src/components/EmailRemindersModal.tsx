import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Mail,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  formatReminderLabel,
  type CalendarEvent,
  type CalendarWorkspace,
} from '../types/calendar';
import {
  computeUpcomingReminders,
  EmailApiError,
  getEmailServiceStatus,
  scheduleReminderEmails,
  sendInstantReminderEmail,
  type EmailServiceStatus,
} from '../lib/emailApi';

interface EmailRemindersModalProps {
  isOpen: boolean;
  calendar: CalendarWorkspace | null;
  events: CalendarEvent[];
  userEmail: string;
  canSendAll: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function EmailRemindersModal({
  isOpen,
  calendar,
  events,
  userEmail,
  canSendAll,
  onClose,
  onToast,
}: EmailRemindersModalProps) {
  const [status, setStatus] = useState<EmailServiceStatus | null>(null);
  const [statusError, setStatusError] = useState<{ message: string; isNotPublished: boolean } | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const checkStatus = () => {
    setLoadingStatus(true);
    setStatusError(null);
    getEmailServiceStatus()
      .then((res) => {
        setStatus(res);
        setStatusError(null);
      })
      .catch((err) => {
        setStatus(null);
        const isNotPublished = err instanceof EmailApiError && err.status === 404;
        setStatusError({
          message:
            err instanceof Error
              ? err.message
              : 'No se pudo conectar con el servidor de correo.',
          isNotPublished,
        });
      })
      .finally(() => setLoadingStatus(false));
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    checkStatus();
  }, [isOpen]);

  const upcoming = useMemo(() => computeUpcomingReminders(events), [events]);
  const batchSlice = upcoming.slice(0, 20);

  if (!isOpen || !calendar) return null;

  const handleSchedule = async (scope: 'self' | 'all') => {
    if (batchSlice.length === 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await scheduleReminderEmails({
        calendarId: calendar.id,
        calendarName: calendar.name,
        scope,
        items: batchSlice.map((it) => ({
          event: it.event,
          daysBefore: it.daysBefore,
        })),
        eventTypes: calendar.eventTypes,
      });
      const targetText =
        scope === 'all'
          ? `${res.recipientsCount} destinatarios`
          : userEmail;
      setFeedback({
        type: 'ok',
        text: `Se programaron ${res.scheduled} recordatorios automáticos para ${targetText}.`,
      });
      onToast(`${res.scheduled} avisos programados en Resend.`);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudieron programar los avisos.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    const sample = events[0];
    if (!sample) return;
    setBusy(true);
    setFeedback(null);
    try {
      await sendInstantReminderEmail({
        calendarId: calendar.id,
        calendarName: calendar.name,
        scope: 'self',
        event: sample,
        eventTypes: calendar.eventTypes,
      });
      setFeedback({
        type: 'ok',
        text: `Correo de prueba enviado a ${userEmail}.`,
      });
      onToast('Mail de prueba enviado.');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo enviar el correo de prueba.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recordatorios por correo
              </h2>
              <p className="text-xs text-slate-500">
                {calendar.name} · Servicio externo Resend
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto thin-scroll px-6 py-5 space-y-5">
          {/* Service status */}
          <div
            className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
              loadingStatus
                ? 'bg-slate-50 border-slate-200 text-slate-500'
                : status?.configured
                  ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                  : statusError
                    ? 'bg-rose-50/80 border-rose-200 text-rose-900'
                    : 'bg-amber-50/80 border-amber-200 text-amber-900'
            }`}
          >
            {loadingStatus ? (
              <span>Verificando conexión con el servicio de correo...</span>
            ) : status?.configured ? (
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Servicio conectado (Resend).</span>{' '}
                  Podés enviar mails de prueba ahora y programar avisos automáticos con hasta 30 días de anticipación.
                  {!status.customFrom && (
                    <p className="mt-1 text-[11px] text-emerald-800/90">
                      Usando remitente de prueba (<span className="font-mono">onboarding@resend.dev</span>). Para enviar a otros correos, verificá tu dominio en Resend y configurá <span className="font-mono">EMAIL_FROM</span>.
                    </p>
                  )}
                </div>
              </div>
            ) : statusError ? (
              <div className="space-y-2">
                <div className="font-semibold">
                  {statusError.isNotPublished
                    ? 'Versión publicada desactualizada'
                    : 'No se pudo verificar la conexión de correo'}
                </div>
                <p>{statusError.message}</p>
                <button
                  type="button"
                  onClick={checkStatus}
                  className="text-xs font-medium underline underline-offset-2 hover:opacity-80"
                >
                  Reintentar verificación
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="font-semibold">
                  Falta conectar tu cuenta de Resend
                </div>
                <p>
                  Para activar el envío real, agregá tu clave en <strong>Settings → Secrets</strong> de AI Studio con el nombre exacto en mayúsculas <span className="font-mono font-semibold">RESEND_API_KEY</span> (y opcionalmente <span className="font-mono font-semibold">EMAIL_FROM</span>). Luego volvé a publicar la app para que tome los cambios en el dominio.
                </p>
              </div>
            )}
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Quick test */}
          {events.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  Probar envío ahora
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Enviará un ejemplo a {userEmail}
                </p>
              </div>
              <button
                type="button"
                disabled={busy || !status?.configured}
                onClick={handleSendTest}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-white border border-indigo-200 hover:bg-indigo-50 disabled:opacity-45 rounded-lg transition-colors shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                Enviar prueba
              </button>
            </div>
          )}

          {/* Upcoming reminders within 30 days */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Próximos avisos (30 días)
                </h3>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {upcoming.length}
              </span>
            </div>

            {upcoming.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl px-4 py-6 text-center text-xs text-slate-500">
                No hay alertas programables en los próximos 30 días. Los avisos se pueden programar a medida que se acercan las fechas exactas de cada evento.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto thin-scroll">
                {batchSlice.map((item) => (
                  <div
                    key={`${item.event.id}-${item.daysBefore}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {item.event.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatReminderLabel(item.daysBefore)} · Evento: {item.event.dateLabel}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 tabular-nums">
                      {item.sendAt.toLocaleDateString('es-AR', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {upcoming.length > 20 && (
              <p className="text-[11px] text-slate-400">
                Se muestran los primeros 20 avisos más próximos por tanda.
              </p>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            Cerrar
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={busy || !status?.configured || batchSlice.length === 0}
              onClick={() => handleSchedule('self')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 disabled:opacity-45 rounded-lg transition-colors"
            >
              <User className="w-3.5 h-3.5 text-indigo-600" />
              Programar solo para mí
            </button>
            {canSendAll && (
              <button
                type="button"
                disabled={busy || !status?.configured || batchSlice.length === 0}
                onClick={() => handleSchedule('all')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 rounded-lg transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                Programar para todos
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
