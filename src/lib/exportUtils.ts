import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DEFAULT_REMINDERS,
  formatReminderLabel,
  formatReminderShort,
  getEventTypeInfo,
  MONTHS_ES,
  STATUS_META,
  type CalendarEvent,
  type EventTypeDef,
} from '../types/calendar';

function formatIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, '');
}

function addOneDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function resolveDates(ev: CalendarEvent, year = 2027): { start: string; end: string } {
  const fallbackStart = `${year}-${String(ev.month + 1).padStart(2, '0')}-15`;
  const start = ev.startDate || fallbackStart;
  const endBase = ev.endDate || start;
  return { start, end: endBase };
}

export function buildGoogleCalendarUrl(
  ev: CalendarEvent,
  eventTypes?: EventTypeDef[],
  year = 2027
): string {
  const { start, end } = resolveDates(ev, year);
  const datesParam = `${formatIcsDate(start)}/${addOneDay(end)}`;
  const typeInfo = getEventTypeInfo(eventTypes, ev.category);
  const reminderDays = Array.isArray(ev.reminders) ? ev.reminders : DEFAULT_REMINDERS;
  const detailsParts = [
    `Tipo: ${typeInfo.name}`,
    `Fecha: ${ev.dateLabel}`,
    `Estado: ${STATUS_META[ev.status].label}`,
    ev.presenter ? `Dicta / Coordina: ${ev.presenter}` : '',
    ev.mandatorySectors.length > 0
      ? `Sectores: ${ev.mandatorySectors.join(', ')}${ev.openToAllNote ? ' (abierto al resto)' : ''}`
      : '',
    ev.duration ? `Duración: ${ev.duration}` : '',
    reminderDays.length > 0
      ? `Recordatorios: ${reminderDays.map(formatReminderLabel).join(', ')}`
      : '',
    ev.objectives ? `\nObjetivos:\n${ev.objectives}` : '',
    ev.description ? `\nDescripción:\n${ev.description}` : '',
  ].filter(Boolean);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: datesParam,
    location: ev.location || 'A definir',
    details: detailsParts.join('\n'),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildReminderMailtoUrl(
  ev: CalendarEvent,
  toEmail: string,
  calendarName: string,
  reminderDays: number[],
  eventTypes?: EventTypeDef[]
): string {
  const typeInfo = getEventTypeInfo(eventTypes, ev.category);
  const subject = `Recordatorio: ${ev.title} (${ev.dateLabel || MONTHS_ES[ev.month]})`;
  const lines = [
    `Calendario: ${calendarName}`,
    `Evento: ${ev.title}`,
    `Tipo: ${typeInfo.name}`,
    `Fecha: ${ev.dateLabel || MONTHS_ES[ev.month]}`,
    `Estado: ${STATUS_META[ev.status].label}`,
    ev.location ? `Lugar: ${ev.location}` : '',
    ev.assignedTo ? `Responsable: ${ev.assignedTo}` : '',
    ev.presenter ? `Dicta / Coordina: ${ev.presenter}` : '',
    reminderDays.length > 0
      ? `Alertas configuradas: ${reminderDays.map(formatReminderLabel).join(', ')}`
      : 'Sin alertas configuradas',
    ev.objectives ? `\nObjetivos:\n${ev.objectives}` : '',
    ev.description ? `\nNotas:\n${ev.description}` : '',
  ].filter(Boolean);
  const params = new URLSearchParams({
    subject,
    body: lines.join('\n'),
  });
  return `mailto:${encodeURIComponent(toEmail || '')}?${params.toString()}`;
}

export function downloadEventIcs(
  ev: CalendarEvent,
  eventTypes?: EventTypeDef[],
  calendarName = 'Calendario Crux',
  year = 2027,
  customReminders?: number[]
): void {
  const { start, end } = resolveDates(ev, year);
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const typeInfo = getEventTypeInfo(eventTypes, ev.category);
  const reminders = Array.isArray(customReminders)
    ? customReminders
    : Array.isArray(ev.reminders)
      ? ev.reminders
      : DEFAULT_REMINDERS;

  const desc = [
    `Calendario: ${calendarName}`,
    `Tipo: ${typeInfo.name}`,
    `Fecha estimada: ${ev.dateLabel}`,
    ev.presenter ? `Dicta/Coordina: ${ev.presenter}` : '',
    ev.mandatorySectors.length ? `Sectores: ${ev.mandatorySectors.join(', ')}` : '',
    reminders.length ? `Recordatorios: ${reminders.map(formatReminderLabel).join(', ')}` : '',
    ev.objectives ? `Objetivos: ${ev.objectives}` : '',
    ev.description || '',
  ]
    .filter(Boolean)
    .join('\n');

  const alarmLines = reminders.flatMap((days) => [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Recordatorio (${formatReminderLabel(days)}): ${ev.title}`)}`,
    `TRIGGER:${days === 0 ? 'PT0S' : `-P${days}D`}`,
    'END:VALARM',
  ]);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Calendario Crux//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.id}@calendario-crux`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${formatIcsDate(start)}`,
    `DTEND;VALUE=DATE:${addOneDay(end)}`,
    `SUMMARY:${escapeIcsText(ev.title)}`,
    `DESCRIPTION:${escapeIcsText(desc)}`,
    `LOCATION:${escapeIcsText(ev.location || 'A definir')}`,
    ...alarmLines,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ev.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportEventsToCsv(
  events: CalendarEvent[],
  eventTypes: EventTypeDef[] | undefined,
  calendarName = 'Calendario_Crux'
): void {
  const safeName = calendarName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const headers = [
    'Mes',
    'Título',
    'Tipo de evento',
    'Fecha / Estimación',
    'Fecha Inicio',
    'Fecha Fin',
    'Estado',
    'Dicta / Coordina',
    'Sectores',
    'Abierto al resto',
    'Lugar',
    'Duración',
    'Responsable',
    'Recordatorios',
    'Avance Checklist',
    'Objetivos',
    'Descripción',
  ];

  const escapeCsv = (val: string) => {
    const clean = val.replace(/\r?\n/g, ' ');
    return `"${clean.replace(/"/g, '""')}"`;
  };

  const rows = events.map((ev) => {
    const done = ev.checklist.filter((c) => c.done).length;
    const total = ev.checklist.length;
    const typeInfo = getEventTypeInfo(eventTypes, ev.category);
    const rem = Array.isArray(ev.reminders) ? ev.reminders : DEFAULT_REMINDERS;
    return [
      MONTHS_ES[ev.month],
      ev.title,
      typeInfo.name,
      ev.dateLabel,
      ev.startDate,
      ev.endDate,
      STATUS_META[ev.status].label,
      ev.presenter,
      ev.mandatorySectors.join(' / '),
      ev.openToAllNote ? 'Sí' : 'No',
      ev.location,
      ev.duration,
      ev.assignedTo,
      rem.length > 0 ? rem.map(formatReminderLabel).join(', ') : 'Ninguno',
      total > 0 ? `${done}/${total}` : 'Sin tareas',
      ev.objectives,
      ev.description,
    ]
      .map((cell) => escapeCsv(String(cell ?? '')))
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportEventsToPdf(
  events: CalendarEvent[],
  eventTypes: EventTypeDef[] | undefined,
  calendarName = 'Calendario Crux',
  year = 2027
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Header band
  doc.setFillColor(79, 70, 229); // indigo-600
  doc.rect(0, 0, pageWidth, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`${calendarName} — ${year}`, 14, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const exportedAt = new Date().toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  doc.text(
    `Calendario Crux · ${events.length} ${events.length === 1 ? 'evento' : 'eventos'} · Exportado el ${exportedAt}`,
    14,
    16.5
  );

  const sorted = [...events].sort((a, b) => {
    if (a.month !== b.month) return a.month - b.month;
    if (a.startDate && b.startDate && a.startDate !== b.startDate) {
      return a.startDate.localeCompare(b.startDate);
    }
    return (a.order ?? 0) - (b.order ?? 0);
  });

  const body = sorted.map((ev) => {
    const typeInfo = getEventTypeInfo(eventTypes, ev.category);
    const done = ev.checklist.filter((c) => c.done).length;
    const total = ev.checklist.length;
    const rem = Array.isArray(ev.reminders) ? ev.reminders : DEFAULT_REMINDERS;
    return [
      MONTHS_ES[ev.month] || '',
      ev.dateLabel || ev.startDate || 'A definir',
      ev.title,
      typeInfo.name,
      ev.mandatorySectors.join(', ') || 'General',
      ev.assignedTo || '—',
      STATUS_META[ev.status]?.label || ev.status,
      total > 0 ? `${done}/${total}` : '—',
      rem.length > 0 ? [...rem].sort((a, b) => b - a).map(formatReminderShort).join(', ') : '—',
    ];
  });

  autoTable(doc, {
    startY: 27,
    head: [[
      'Mes',
      'Fecha',
      'Evento',
      'Tipo',
      'Sectores',
      'Responsable',
      'Estado',
      'Tareas',
      'Alertas',
    ]],
    body: body.length > 0 ? body : [['—', '—', 'Sin eventos para los filtros actuales', '—', '—', '—', '—', '—', '—']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 30 },
      2: { cellWidth: 66, fontStyle: 'bold' },
      3: { cellWidth: 31 },
      4: { cellWidth: 36 },
      5: { cellWidth: 26 },
      6: { cellWidth: 24 },
      7: { cellWidth: 14, halign: 'center' },
      8: { cellWidth: 22 },
    },
    margin: { left: 14, right: 14, bottom: 14 },
    didDrawPage: (data) => {
      const totalPages = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Calendario Crux · ${calendarName}`,
        14,
        pageHeight - 6
      );
      doc.text(
        `Página ${data.pageNumber} de ${totalPages}`,
        pageWidth - 14,
        pageHeight - 6,
        { align: 'right' }
      );
    },
  });

  const safeName = calendarName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Calendario_Crux';

  doc.save(`${safeName}_${year}.pdf`);
}
