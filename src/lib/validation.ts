import {
  COLOR_PALETTES,
  DEFAULT_REMINDERS,
  type CalendarEvent,
  type ChecklistItem,
  type ColorKey,
  type EventTypeDef,
} from '../types/calendar';

export function safeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function slugifyTypeId(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return clean || safeId('tipo');
}

export function clampStr(val: string | undefined | null, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export function sanitizeChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items
    .slice(0, 30)
    .map((item) => ({
      id: clampStr(item.id || safeId('ck'), 64).replace(/[^a-zA-Z0-9_-]/g, '') || safeId('ck'),
      text: clampStr(item.text, 240),
      done: Boolean(item.done),
      assignee: clampStr(item.assignee, 80),
    }))
    .filter((item) => item.text.length > 0);
}

export function sanitizeStringList(list: string[], maxItems: number, maxLen: number): string[] {
  return Array.from(
    new Set(
      list
        .map((s) => clampStr(s, maxLen))
        .filter(Boolean)
    )
  ).slice(0, maxItems);
}

export function sanitizeEventTypes(types: EventTypeDef[]): EventTypeDef[] {
  const validKeys = Object.keys(COLOR_PALETTES) as ColorKey[];
  const seen = new Set<string>();
  const out: EventTypeDef[] = [];
  for (const t of types) {
    const name = clampStr(t.name, 60);
    if (!name) continue;
    let id = clampStr(t.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!id) id = slugifyTypeId(name);
    if (seen.has(id)) id = `${id}_${out.length}`;
    seen.add(id);
    const colorKey: ColorKey = validKeys.includes(t.colorKey) ? t.colorKey : 'indigo';
    out.push({ id, name, colorKey });
    if (out.length >= 25) break;
  }
  if (out.length === 0) {
    return [{ id: 'general', name: 'General', colorKey: 'indigo' }];
  }
  return out;
}

export function sanitizeReminders(days?: number[]): number[] {
  const source = Array.isArray(days) ? days : DEFAULT_REMINDERS;
  return Array.from(
    new Set(
      source
        .map((d) => Math.round(Number(d)))
        .filter((d) => Number.isFinite(d) && d >= 0 && d <= 365)
    )
  )
    .sort((a, b) => b - a)
    .slice(0, 15);
}

export function sanitizeEventPayload(
  ev: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
): Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> {
  const safeCat =
    clampStr(ev.category, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  return {
    title: clampStr(ev.title, 180) || 'Evento sin título',
    category: safeCat,
    month: Math.min(11, Math.max(0, Math.round(ev.month))),
    dateType: ev.dateType,
    startDate: clampStr(ev.startDate, 20),
    endDate: clampStr(ev.endDate, 20),
    dateLabel: clampStr(ev.dateLabel, 120) || 'A definir',
    status: ev.status,
    presenter: clampStr(ev.presenter, 240),
    mandatorySectors: sanitizeStringList(ev.mandatorySectors, 15, 60),
    openToAllNote: Boolean(ev.openToAllNote),
    location: clampStr(ev.location, 160) || 'A definir',
    duration: clampStr(ev.duration, 80),
    objectives: clampStr(ev.objectives, 1200),
    description: clampStr(ev.description, 2400),
    assignedTo: clampStr(ev.assignedTo, 120) || 'General',
    checklist: sanitizeChecklist(ev.checklist),
    reminders: sanitizeReminders(ev.reminders),
    order: Math.min(10000, Math.max(0, Math.round(ev.order || 0))),
  };
}
