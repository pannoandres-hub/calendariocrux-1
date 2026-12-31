import { auth } from './firebase';
import {
  DEFAULT_REMINDERS,
  getEventTypeInfo,
  STATUS_META,
  type CalendarEvent,
  type EventTypeDef,
} from '../types/calendar';

export interface EmailServiceStatus {
  configured: boolean;
  provider: string;
  customFrom: boolean;
  maxScheduleDays: number;
}

export interface EmailEventPayload {
  id: string;
  title: string;
  typeName: string;
  dateLabel: string;
  startDate: string;
  location: string;
  assignedTo: string;
  presenter: string;
  objectives: string;
  description: string;
  statusLabel: string;
}

export interface ScheduledReminderCandidate {
  event: CalendarEvent;
  daysBefore: number;
  sendAt: Date;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Iniciá sesión con Google para usar el envío de correos.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export function mapEventForEmail(
  ev: CalendarEvent,
  eventTypes?: EventTypeDef[]
): EmailEventPayload {
  const typeInfo = getEventTypeInfo(eventTypes, ev.category);
  return {
    id: ev.id,
    title: ev.title,
    typeName: typeInfo.name,
    dateLabel: ev.dateLabel || ev.startDate || 'A definir',
    startDate: ev.startDate || '',
    location: ev.location || 'A definir',
    assignedTo: ev.assignedTo || '',
    presenter: ev.presenter || '',
    objectives: ev.objectives || '',
    description: ev.description || '',
    statusLabel: STATUS_META[ev.status]?.label || ev.status,
  };
}

export function computeReminderSendDate(startDateStr: string, daysBefore: number): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) return null;
  const [y, m, d] = startDateStr.split('-').map(Number);
  // 09:00 AM Argentina (UTC-3) = 12:00:00 UTC
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() - daysBefore);
  return dt;
}

export function computeUpcomingReminders(
  events: CalendarEvent[],
  windowDays = 29.5
): ScheduledReminderCandidate[] {
  const now = Date.now();
  const minMs = now + 2 * 60 * 1000;
  const maxMs = now + windowDays * 24 * 60 * 60 * 1000;
  const list: ScheduledReminderCandidate[] = [];

  for (const ev of events) {
    if (!ev.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(ev.startDate)) continue;
    const daysList = Array.isArray(ev.reminders) ? ev.reminders : DEFAULT_REMINDERS;
    for (const daysBefore of daysList) {
      const sendAt = computeReminderSendDate(ev.startDate, daysBefore);
      if (!sendAt) continue;
      const ms = sendAt.getTime();
      if (ms > minMs && ms <= maxMs) {
        list.push({ event: ev, daysBefore, sendAt });
      }
    }
  }

  return list.sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime());
}

export class EmailApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'EmailApiError';
    this.status = status;
  }
}

export async function getEmailServiceStatus(): Promise<EmailServiceStatus> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/email/status', { headers });
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};

  if (res.status === 404 || (!isJson && res.ok)) {
    throw new EmailApiError(
      'Esta versión publicada todavía no incluye el servidor de correo. Volvé a publicar la app desde AI Studio para activarlo en este dominio.',
      404
    );
  }
  if (!res.ok) {
    throw new EmailApiError(
      data.error || `No se pudo verificar el servicio de correo (HTTP ${res.status}).`,
      res.status
    );
  }
  return data as EmailServiceStatus;
}

export async function sendInstantReminderEmail(params: {
  calendarId: string;
  calendarName: string;
  scope: 'self' | 'all';
  daysBefore?: number;
  event: CalendarEvent;
  eventTypes?: EventTypeDef[];
}): Promise<{ ok: boolean; emailId?: string; recipientsCount: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/email/send-reminder', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      calendarId: params.calendarId,
      calendarName: params.calendarName,
      scope: params.scope,
      daysBefore: params.daysBefore,
      event: mapEventForEmail(params.event, params.eventTypes),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo enviar el correo.');
  }
  return data as { ok: boolean; emailId?: string; recipientsCount: number };
}

export async function scheduleReminderEmails(params: {
  calendarId: string;
  calendarName: string;
  scope: 'self' | 'all';
  items: Array<{ event: CalendarEvent; daysBefore: number }>;
  eventTypes?: EventTypeDef[];
}): Promise<{
  ok: boolean;
  scheduled: number;
  skippedPast: number;
  skippedTooFar: number;
  recipientsCount: number;
  errors?: string[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/email/schedule-reminders', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      calendarId: params.calendarId,
      calendarName: params.calendarName,
      scope: params.scope,
      items: params.items.slice(0, 20).map((it) => ({
        event: mapEventForEmail(it.event, params.eventTypes),
        daysBefore: it.daysBefore,
      })),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudieron programar los recordatorios.');
  }
  return data as {
    ok: boolean;
    scheduled: number;
    skippedPast: number;
    skippedTooFar: number;
    recipientsCount: number;
    errors?: string[];
  };
}
