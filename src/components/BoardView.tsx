import { useState } from 'react';
import { CheckSquare, MapPin, Plus, Users } from 'lucide-react';
import {
  getEventTypeInfo,
  MONTHS_ES,
  STATUS_META,
  type CalendarEvent,
  type EventTypeDef,
} from '../types/calendar';

interface BoardViewProps {
  events: CalendarEvent[];
  eventTypes: EventTypeDef[];
  highSeasonMonths: number[];
  onSelectEvent: (ev: CalendarEvent) => void;
  onMoveEventMonth: (ev: CalendarEvent, newMonth: number) => void;
  onCreateInMonth: (month: number) => void;
  canEditEvent: (ev: CalendarEvent) => boolean;
  canCreate: boolean;
}

type GroupMode = 'month' | 'quarter';

const QUARTERS = [
  { id: 0, label: '1.º Cuatrimestre', range: 'Enero – Abril', months: [0, 1, 2, 3], targetMonth: 0 },
  { id: 1, label: '2.º Cuatrimestre', range: 'Mayo – Agosto', months: [4, 5, 6, 7], targetMonth: 4 },
  { id: 2, label: '3.º Cuatrimestre', range: 'Septiembre – Diciembre', months: [8, 9, 10, 11], targetMonth: 8 },
];

export function BoardView({
  events,
  eventTypes,
  highSeasonMonths,
  onSelectEvent,
  onMoveEventMonth,
  onCreateInMonth,
  canEditEvent,
  canCreate,
}: BoardViewProps) {
  const [groupMode, setGroupMode] = useState<GroupMode>('month');
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<number | null>(null);

  const handleDropMonth = (targetMonth: number) => {
    setDragOverCol(null);
    if (!dragEventId) return;
    const ev = events.find((e) => e.id === dragEventId);
    setDragEventId(null);
    if (!ev || !canEditEvent(ev)) return;
    if (ev.month !== targetMonth) {
      onMoveEventMonth(ev, targetMonth);
    }
  };

  const renderCard = (ev: CalendarEvent, showMonthTag = false) => {
    const info = getEventTypeInfo(eventTypes, ev.category);
    const st = STATUS_META[ev.status];
    const editable = canEditEvent(ev);
    const done = ev.checklist.filter((c) => c.done).length;
    const total = ev.checklist.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    return (
      <div
        key={ev.id}
        draggable={editable}
        onDragStart={(e) => {
          setDragEventId(ev.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => {
          setDragEventId(null);
          setDragOverCol(null);
        }}
        onClick={() => onSelectEvent(ev)}
        className={`rounded-lg border p-3 cursor-pointer transition-all ${info.style.bg} ${info.style.hoverBg} ${info.style.border} ${
          dragEventId === ev.id ? 'opacity-40 scale-[0.98]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-700 mb-1.5">
          <span className="font-medium truncate">{info.name}</span>
          <span className="shrink-0 font-mono tabular-nums text-[10px] opacity-80">
            {showMonthTag ? `${MONTHS_ES[ev.month].slice(0, 3)} · ` : ''}
            {st.label}
          </span>
        </div>

        <h4 className={`text-sm font-semibold ${info.style.text} leading-snug mb-2`}>
          {ev.title}
        </h4>

        <div className="space-y-1 text-xs text-slate-700/90">
          <p className="truncate">{ev.dateLabel}</p>
          {ev.mandatorySectors.length > 0 && (
            <p className="flex items-center gap-1.5 truncate">
              <Users className="w-3 h-3 shrink-0 opacity-60" />
              <span className="truncate">{ev.mandatorySectors.join(', ')}</span>
            </p>
          )}
          <p className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3 h-3 shrink-0 opacity-60" />
            <span className="truncate">{ev.location || 'A definir'}</span>
          </p>
        </div>

        {total > 0 && (
          <div className="mt-2.5 pt-2 border-t border-black/5">
            <div className="flex items-center justify-between text-[11px] text-slate-700 mb-1">
              <span className="inline-flex items-center gap-1">
                <CheckSquare className="w-3 h-3 opacity-70" />
                Tareas
              </span>
              <span className="font-mono tabular-nums">
                {done}/{total}
              </span>
            </div>
            <div className="h-1 w-full bg-white/75 rounded-full overflow-hidden">
              <div
                className="h-full bg-slate-900/70 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setGroupMode('month')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              groupMode === 'month'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Por mes (Ene–Dic)
          </button>
          <button
            type="button"
            onClick={() => setGroupMode('quarter')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              groupMode === 'quarter'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Por cuatrimestre
          </button>
        </div>
        <p className="text-xs text-slate-500">
          Arrastrá las tarjetas entre columnas para moverlas de mes.
        </p>
      </div>

      {groupMode === 'month' ? (
        <div className="flex gap-4 overflow-x-auto pb-4 thin-scroll snap-x snap-mandatory">
          {MONTHS_ES.map((monthName, monthIdx) => {
            const colEvents = events
              .filter((ev) => ev.month === monthIdx)
              .sort((a, b) => a.order - b.order);
            const high = highSeasonMonths.includes(monthIdx);
            const isOver = dragOverCol === monthIdx;
            return (
              <div
                key={monthName}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(monthIdx);
                }}
                onDragLeave={() => {
                  if (dragOverCol === monthIdx) setDragOverCol(null);
                }}
                onDrop={() => handleDropMonth(monthIdx)}
                className={`snap-start w-[285px] shrink-0 rounded-xl border transition-colors flex flex-col max-h-[calc(100vh-240px)] ${
                  isOver
                    ? 'bg-indigo-50/70 border-indigo-400'
                    : high
                      ? 'bg-amber-50/40 border-amber-200/90'
                      : 'bg-white/90 border-slate-200'
                }`}
              >
                <div className="px-3.5 py-3 border-b border-slate-200/70 flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {monthName}
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {colEvents.length}
                      </span>
                    </div>
                    {high && (
                      <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                        Alta temporada
                      </p>
                    )}
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onCreateInMonth(monthIdx)}
                      title={`Agregar en ${monthName}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 transition-colors shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto thin-scroll flex-1">
                  {colEvents.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      Sin eventos
                    </div>
                  ) : (
                    colEvents.map((ev) => renderCard(ev, false))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {QUARTERS.map((q) => {
            const colEvents = events
              .filter((ev) => q.months.includes(ev.month))
              .sort((a, b) => a.month - b.month || a.order - b.order);
            const isOver = dragOverCol === q.targetMonth;
            return (
              <div
                key={q.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(q.targetMonth);
                }}
                onDragLeave={() => {
                  if (dragOverCol === q.targetMonth) setDragOverCol(null);
                }}
                onDrop={() => handleDropMonth(q.targetMonth)}
                className={`rounded-xl border transition-colors flex flex-col ${
                  isOver
                    ? 'bg-indigo-50/70 border-indigo-400'
                    : 'bg-white/90 border-slate-200'
                }`}
              >
                <div className="px-4 py-3 border-b border-slate-200/70 flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{q.label}</h3>
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {colEvents.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{q.range}</p>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => onCreateInMonth(q.targetMonth)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                      title={`Agregar en ${q.label}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="p-3 space-y-2.5">
                  {colEvents.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">
                      Sin eventos
                    </div>
                  ) : (
                    colEvents.map((ev) => renderCard(ev, true))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
