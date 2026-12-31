import { ArrowUpDown, CheckSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  getEventTypeInfo,
  MONTHS_ES,
  STATUS_META,
  type CalendarEvent,
  type EventStatus,
  type EventTypeDef,
} from '../types/calendar';

interface ListViewProps {
  events: CalendarEvent[];
  eventTypes: EventTypeDef[];
  highSeasonMonths: number[];
  onSelectEvent: (ev: CalendarEvent) => void;
  onQuickStatusChange: (ev: CalendarEvent, status: EventStatus) => void;
  canEditEvent: (ev: CalendarEvent) => boolean;
}

type SortKey = 'month' | 'title' | 'category' | 'status';

export function ListView({
  events,
  eventTypes,
  highSeasonMonths,
  onSelectEvent,
  onQuickStatusChange,
  canEditEvent,
}: ListViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('month');
  const [sortAsc, setSortAsc] = useState(true);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const sorted = useMemo(() => {
    const copy = [...events];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'month') {
        cmp = a.month - b.month || (a.startDate || '').localeCompare(b.startDate || '') || a.order - b.order;
      } else if (sortKey === 'title') {
        cmp = a.title.localeCompare(b.title, 'es');
      } else if (sortKey === 'category') {
        cmp = a.category.localeCompare(b.category);
      } else {
        cmp = a.status.localeCompare(b.status);
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [events, sortKey, sortAsc]);

  if (sorted.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <p className="text-sm font-medium text-slate-800">
          No hay eventos que coincidan
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Creá un evento nuevo o limpiá los filtros activos.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto thin-scroll">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
              <th className="py-3 pl-4 pr-3">
                <button
                  type="button"
                  onClick={() => toggleSort('month')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Mes
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('title')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Evento
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('category')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Tipo
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 px-3">Fecha</th>
              <th className="py-3 px-3">Responsable</th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => toggleSort('status')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  Estado
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="py-3 pl-3 pr-4 text-right">Tareas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {sorted.map((ev) => {
              const info = getEventTypeInfo(eventTypes, ev.category);
              const st = STATUS_META[ev.status];
              const high = highSeasonMonths.includes(ev.month);
              const done = ev.checklist.filter((c) => c.done).length;
              const total = ev.checklist.length;
              const editable = canEditEvent(ev);
              return (
                <tr
                  key={ev.id}
                  onClick={() => onSelectEvent(ev)}
                  className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                >
                  <td className="py-3 pl-4 pr-3 whitespace-nowrap align-middle">
                    <div className="text-sm font-medium text-slate-900">
                      {MONTHS_ES[ev.month]}
                    </div>
                    {high && (
                      <div className="text-[11px] text-amber-800">Alta temp.</div>
                    )}
                  </td>
                  <td className="py-3 px-3 max-w-[290px] align-middle">
                    <div className="font-medium text-slate-900 line-clamp-1">
                      {ev.title}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {ev.mandatorySectors.join(', ') || 'General'} · {ev.location || 'A definir'}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap align-middle">
                    <span
                      className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md border ${info.style.bg} ${info.style.text} ${info.style.border}`}
                    >
                      {info.name}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap align-middle tabular-nums">
                    {ev.dateLabel}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 max-w-[200px] truncate align-middle">
                    {ev.assignedTo || ev.presenter || '—'}
                  </td>
                  <td
                    className="py-3 px-3 whitespace-nowrap align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {editable ? (
                      <select
                        value={ev.status}
                        onChange={(e) => onQuickStatusChange(ev, e.target.value as EventStatus)}
                        className={`text-xs font-medium px-2 py-1 rounded-md border border-transparent hover:border-slate-300 cursor-pointer ${st.bg} ${st.textColor}`}
                      >
                        {(Object.keys(STATUS_META) as EventStatus[]).map((key) => (
                          <option key={key} value={key}>
                            {STATUS_META[key].label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span
                        className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md ${st.bg} ${st.textColor}`}
                      >
                        {st.label}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap align-middle">
                    {total > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-600">
                        <CheckSquare className="w-3.5 h-3.5 text-slate-400" />
                        {done}/{total}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
