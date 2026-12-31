import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon,
  CheckSquare,
  MapPin,
} from 'lucide-react';
import {
  getEventTypeInfo,
  MONTHS_ES,
  STATUS_META,
  type CalendarEvent,
  type EventTypeDef,
} from '../types/calendar';

interface CalendarViewProps {
  events: CalendarEvent[];
  year: number;
  eventTypes: EventTypeDef[];
  highSeasonMonths: number[];
  selectedMonth: number;
  onChangeMonth: (month: number) => void;
  onSelectEvent: (ev: CalendarEvent) => void;
  onCreateOnDate: (dateStr: string, month: number) => void;
  onMoveEventDate: (ev: CalendarEvent, newDateStr: string, newMonth: number) => void;
  canEditEvent: (ev: CalendarEvent) => boolean;
  canCreate: boolean;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function getMonthGrid(year: number, month: number): { dateStr: string; day: number; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const cells: { dateStr: string; day: number; inMonth: boolean }[] = [];

  for (let i = startOffset - 1; i >= 0; i--) {
    const day = prevMonthDays - i;
    const prevM = month - 1;
    const y = prevM < 0 ? year - 1 : year;
    const m = prevM < 0 ? 11 : prevM;
    cells.push({
      dateStr: `${y}-${pad(m + 1)}-${pad(day)}`,
      day,
      inMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      dateStr: `${year}-${pad(month + 1)}-${pad(d)}`,
      day: d,
      inMonth: true,
    });
  }

  const remainder = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let d = 1; d <= remainder; d++) {
    const nextM = month + 1;
    const y = nextM > 11 ? year + 1 : year;
    const m = nextM > 11 ? 0 : nextM;
    cells.push({
      dateStr: `${y}-${pad(m + 1)}-${pad(d)}`,
      day: d,
      inMonth: false,
    });
  }

  return cells;
}

export function CalendarView({
  events,
  year,
  eventTypes,
  highSeasonMonths,
  selectedMonth,
  onChangeMonth,
  onSelectEvent,
  onCreateOnDate,
  onMoveEventDate,
  canEditEvent,
  canCreate,
}: CalendarViewProps) {
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const cells = useMemo(() => getMonthGrid(year, selectedMonth), [year, selectedMonth]);

  const monthEvents = useMemo(
    () => events.filter((ev) => ev.month === selectedMonth),
    [events, selectedMonth]
  );

  const unscheduledEvents = useMemo(
    () => monthEvents.filter((ev) => !ev.startDate),
    [monthEvents]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      if (!ev.startDate) continue;
      const start = ev.startDate;
      const end = ev.endDate && ev.endDate >= start ? ev.endDate : start;

      if (ev.dateType === 'range' || ev.dateType === 'exact') {
        const s = new Date(start + 'T00:00:00');
        const e = new Date(end + 'T00:00:00');
        let count = 0;
        const cur = new Date(s);
        while (cur <= e && count < 10) {
          const key = `${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`;
          const list = map.get(key) || [];
          list.push(ev);
          map.set(key, list);
          cur.setDate(cur.getDate() + 1);
          count++;
        }
      } else {
        const list = map.get(start) || [];
        list.push(ev);
        map.set(start, list);
      }
    }
    return map;
  }, [events]);

  const isHighSeason = highSeasonMonths.includes(selectedMonth);
  const yearPrefix = `${year}-`;

  const handleDrop = (dateStr: string) => {
    setDragOverDate(null);
    if (!dragEventId) return;
    const ev = events.find((e) => e.id === dragEventId);
    setDragEventId(null);
    if (!ev || !canEditEvent(ev)) return;
    if (!dateStr.startsWith(yearPrefix)) return;
    const newMonth = Number(dateStr.slice(5, 7)) - 1;
    onMoveEventDate(ev, dateStr, newMonth);
  };

  return (
    <div className="space-y-4">
      {/* Month selector header */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => onChangeMonth(selectedMonth === 0 ? 11 : selectedMonth - 1)}
              aria-label="Mes anterior"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeMonth(selectedMonth === 11 ? 0 : selectedMonth + 1)}
              aria-label="Mes siguiente"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 border-l border-slate-200 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              {MONTHS_ES[selectedMonth]} {year}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {monthEvents.length} {monthEvents.length === 1 ? 'evento' : 'eventos'}
            </span>
            {isHighSeason && (
              <span className="inline-flex items-center text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                Alta temporada
              </span>
            )}
          </div>
        </div>

        {/* Quick 12-month strip */}
        <div className="flex items-center gap-1 overflow-x-auto thin-scroll pb-1 sm:pb-0">
          {MONTHS_ES.map((m, idx) => {
            const active = idx === selectedMonth;
            const high = highSeasonMonths.includes(idx);
            return (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMonth(idx)}
                title={high ? `${m} · Alta temporada` : m}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : high
                      ? 'text-amber-800 hover:bg-amber-50'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {m.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet Month Grid */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="px-3 py-2 text-xs font-medium text-slate-500 border-r last:border-r-0 border-slate-200/70"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.dateStr) || [];
            const isOver = dragOverDate === cell.dateStr;
            const inYear = cell.dateStr.startsWith(yearPrefix);
            return (
              <div
                key={cell.dateStr}
                onDragOver={(e) => {
                  if (!inYear) return;
                  e.preventDefault();
                  setDragOverDate(cell.dateStr);
                }}
                onDragLeave={() => {
                  if (dragOverDate === cell.dateStr) setDragOverDate(null);
                }}
                onDrop={() => handleDrop(cell.dateStr)}
                onClick={() => {
                  if (canCreate && inYear) {
                    onCreateOnDate(cell.dateStr, Number(cell.dateStr.slice(5, 7)) - 1);
                  }
                }}
                className={`min-h-[120px] p-2 border-b border-r border-slate-200/70 transition-colors group relative flex flex-col gap-1.5 ${
                  !cell.inMonth ? 'bg-slate-50/60 text-slate-400' : 'bg-white'
                } ${isOver ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-400' : ''} ${
                  canCreate && inYear ? 'cursor-pointer hover:bg-slate-50/50' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      cell.inMonth ? 'font-medium text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {canCreate && inYear && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateOnDate(cell.dateStr, Number(cell.dateStr.slice(5, 7)) - 1);
                      }}
                      title="Agregar evento"
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-1 flex-1">
                  {dayEvents.map((ev) => {
                    const info = getEventTypeInfo(eventTypes, ev.category);
                    const editable = canEditEvent(ev);
                    const done = ev.checklist.filter((c) => c.done).length;
                    const total = ev.checklist.length;
                    return (
                      <div
                        key={ev.id}
                        draggable={editable}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDragEventId(ev.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDragEventId(null);
                          setDragOverDate(null);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEvent(ev);
                        }}
                        className={`${info.style.bg} ${info.style.hoverBg} ${info.style.text} border ${info.style.border} rounded-md px-2 py-1 text-[11px] leading-snug font-medium cursor-pointer transition-colors ${
                          dragEventId === ev.id ? 'opacity-40' : ''
                        }`}
                        title={`${ev.title} · ${info.name}`}
                      >
                        <div className="line-clamp-2">{ev.title}</div>
                        {total > 0 && (
                          <div className="mt-0.5 text-[10px] opacity-75 font-mono tabular-nums">
                            {done}/{total} tareas
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile Agenda View */}
      <div className="md:hidden space-y-2.5">
        {monthEvents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
            <CalendarIcon className="w-6 h-6 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-600">
              No hay eventos en {MONTHS_ES[selectedMonth]}.
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={() => onCreateOnDate(`${year}-${pad(selectedMonth + 1)}-15`, selectedMonth)}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar evento
              </button>
            )}
          </div>
        ) : (
          monthEvents.map((ev) => {
            const info = getEventTypeInfo(eventTypes, ev.category);
            const st = STATUS_META[ev.status];
            const done = ev.checklist.filter((c) => c.done).length;
            const total = ev.checklist.length;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev)}
                className={`w-full text-left ${info.style.bg} border ${info.style.border} rounded-xl p-4 transition-colors`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-700 mb-1.5">
                  <span className="font-medium">{info.name}</span>
                  <span className="font-mono tabular-nums">{st.label}</span>
                </div>
                <h3 className={`text-sm font-semibold ${info.style.text} mb-1.5 leading-snug`}>
                  {ev.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700/90">
                  <span className="inline-flex items-center gap-1">
                    <CalendarIcon className="w-3.5 h-3.5 opacity-70" />
                    {ev.dateLabel}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 opacity-70" />
                    {ev.location || 'A definir'}
                  </span>
                  {total > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <CheckSquare className="w-3.5 h-3.5 opacity-70" />
                      {done}/{total}
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      {unscheduledEvents.length > 0 && (
        <div className="hidden md:block bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 mb-2.5">
            Sin fecha exacta en {MONTHS_ES[selectedMonth]} ({unscheduledEvents.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {unscheduledEvents.map((ev) => {
              const info = getEventTypeInfo(eventTypes, ev.category);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className={`${info.style.bg} ${info.style.hoverBg} ${info.style.text} border ${info.style.border} rounded-lg px-3 py-1.5 text-xs font-medium transition-colors`}
                >
                  {ev.title} · {ev.dateLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
